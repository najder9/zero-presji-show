\set ON_ERROR_STOP on

begin;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-000000000006')
on conflict do nothing;

-- A synthetic enabled definition is a CI fixture only. No real competition is seeded.
insert into public.competition_definitions (
  key, title, rules_version, implementation_key,
  verification_reference, verified_at, enabled
)
values (
  'test-only',
  'Konkurencja testowa',
  'test-1',
  'test-implementation-v1',
  'CI fixture only; not a real Zero Presji Show ruleset',
  now(),
  true
);

-- Disabled definitions must never appear in the host's launchable list.
insert into public.competition_definitions (
  key, title, rules_version, implementation_key,
  verification_reference, verified_at, enabled
)
values (
  'test-disabled',
  'Wyłączona definicja testowa',
  'test-1',
  'test-disabled-v1',
  'CI fixture only',
  now(),
  false
);

select count(*) >= 50 as seeded_merlin_bank_has_variety
from public.merlin_card_bank \gset
\if :seeded_merlin_bank_has_variety
\else
  \echo 'FAIL: production Merlin card bank should include at least 50 original prompts'
  \quit 1
\endif

-- Use a tiny synthetic card bank to verify no-repeat draws and automatic deck cycling.
-- The migration's real curated cards are restored in production; this fixture rolls back with this test.
delete from public.merlin_card_bank;
insert into public.merlin_card_bank (card_key, character_name, category, forbidden_words)
values
  ('fixture-a', 'Postać testowa A', 'fictional_character', array['tabu-a1', 'tabu-a2', 'tabu-a3']),
  ('fixture-b', 'Postać testowa B', 'real_person', array['tabu-b1', 'tabu-b2', 'tabu-b3']),
  ('fixture-c', 'Postać testowa C', 'fictional_character', array['tabu-c1', 'tabu-c2', 'tabu-c3']);

-- Host creates a room. PIN and TV key are returned once; only hashes are stored.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select public.get_server_time() is not null as postgres_clock_available \gset
\if :postgres_clock_available
\else
  \echo 'FAIL: authenticated PostgreSQL server clock RPC returned no timestamp'
  \quit 1
\endif
select public.create_room(8, 2, 'human', 'showman') as created \gset
select (:'created'::jsonb ->> 'room_id') as room_id \gset
select (:'created'::jsonb ->> 'pin') as pin \gset
select (:'created'::jsonb ->> 'studio_key') as studio_key \gset

-- The host can persist a selected subset using canonical competition keys.
select public.set_room_competitions(
  :'room_id'::uuid,
  array['zero-presji-final-bomb','usta-usta']::text[]
) = array['zero-presji-final-bomb','usta-usta']::text[] as competition_selection_saved \gset
\if :competition_selection_saved
\else
  \echo 'FAIL: host could not save the selected competition subset'
  \quit 1
\endif

select enabled_competitions = array['zero-presji-final-bomb','usta-usta']::text[]
  as competition_selection_is_publicly_synchronized
from public.room_public_state
where room_id = :'room_id'::uuid \gset
\if :competition_selection_is_publicly_synchronized
\else
  \echo 'FAIL: public room state did not receive the selected competitions'
  \quit 1
\endif

-- Only a host can enumerate definitions, and the private table is not directly readable.
select count(*) = 1 as host_sees_only_enabled_verified_definition
from public.list_launchable_competitions(:'room_id'::uuid) \gset
\if :host_sees_only_enabled_verified_definition
\else
  \echo 'FAIL: host did not receive exactly the enabled verified definition'
  \quit 1
\endif

select not has_table_privilege(current_user, 'public.competition_definitions', 'SELECT')
  as definitions_table_is_private \gset
\if :definitions_table_is_private
\else
  \echo 'FAIL: authenticated role can read the private competition definitions table'
  \quit 1
\endif

select (
  length(:'pin') = 8
  and :'pin' ~ '^[A-F0-9]{8}$'
  and length(:'studio_key') = 48
) as credentials_have_expected_shape \gset
\if :credentials_have_expected_shape
\else
  \echo 'FAIL: generated join credentials have an unexpected format'
  \quit 1
\endif

-- Two guests join using separate anonymous identities.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.join_room(:'pin', 'Ada') as first_join \gset
select (:'first_join'::jsonb ->> 'player_id') as player_one_id \gset

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
select public.join_room(:'pin', 'Olek') as second_join \gset
select (:'second_join'::jsonb ->> 'player_id') as player_two_id \gset

-- Authenticated players have execute access to the RPC but fail its host-role check.
select set_config('test.room_id', :'room_id', true);
select set_config('test.player_id', :'player_one_id', true);
do $hostgate$
declare
  host_gate_worked boolean := false;
  selection_gate_worked boolean := false;
  merlin_gate_worked boolean := false;
  merlin_ai_context_gate_worked boolean := false;
  merlin_ai_save_gate_worked boolean := false;
begin
  begin
    perform 1
    from public.list_launchable_competitions(current_setting('test.room_id')::uuid);
  exception when others then
    host_gate_worked := sqlerrm = 'HOST_ONLY';
  end;
  begin
    perform public.deal_merlin_card(
      current_setting('test.room_id')::uuid,
      current_setting('test.player_id')::uuid
    );
  exception when others then
    merlin_gate_worked := sqlerrm = 'HOST_ONLY';
  end;
  if not host_gate_worked then
    raise exception 'FAIL: non-host was not rejected by competition discovery';
  end if;
  begin
    perform public.set_room_competitions(
      current_setting('test.room_id')::uuid,
      array['usta-usta']::text[]
    );
  exception when others then
    selection_gate_worked := sqlerrm = 'HOST_ONLY';
  end;
  if not selection_gate_worked then
    raise exception 'FAIL: non-host was not rejected by competition selection';
  end if;
  if not merlin_gate_worked then
    raise exception 'FAIL: non-host was not rejected by Merlin card dealing';
  end if;
  begin
    perform public.begin_merlin_ai_generation(current_setting('test.room_id')::uuid);
  exception when others then
    merlin_ai_context_gate_worked := sqlerrm = 'HOST_ONLY';
  end;
  begin
    perform public.save_merlin_ai_generated_card(
      current_setting('test.room_id')::uuid,
      current_setting('test.player_id')::uuid,
      'Nieautoryzowana postać',
      'fictional_character',
      array[]::text[],
      array['tabu alpha', 'tabu beta', 'tabu gamma']
    );
  exception when others then
    merlin_ai_save_gate_worked := sqlerrm = 'HOST_ONLY';
  end;
  if not merlin_ai_context_gate_worked or not merlin_ai_save_gate_worked then
    raise exception 'FAIL: a non-host could begin or save AI-generated cards';
  end if;
end;
$hostgate$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select count(*) = 2 as player_joins_are_journaled
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'player_joined'
  and public_payload ->> 'nickname' in ('Ada', 'Olek') \gset
\if :player_joins_are_journaled
\else
  \echo 'FAIL: player join events were not recorded'
  \quit 1
\endif

-- A host can remove a participant; roster and membership are removed together.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000005', true);
select public.join_room(:'pin', 'Usuwany') as removed_join \gset
select (:'removed_join'::jsonb ->> 'player_id') as removed_player_id \gset

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.remove_room_player(
  :'room_id'::uuid, :'removed_player_id'::uuid, 'Test usunięcia'
);

select count(*) = 0 as removed_player_absent
from public.room_players
where room_id = :'room_id'::uuid and id = :'removed_player_id'::uuid \gset
\if :removed_player_absent
\else
  \echo 'FAIL: host removal left the player in the roster'
  \quit 1
\endif

select count(*) = 1 as removal_event_recorded
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'player_removed'
  and public_payload ->> 'nickname' = 'Usuwany' \gset
\if :removal_event_recorded
\else
  \echo 'FAIL: host removal was not recorded in the event history'
  \quit 1
\endif

-- A participant can also leave voluntarily and is recorded as a public event.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000006', true);
select public.join_room(:'pin', 'Wychodzacy') as leaving_join \gset
select (:'leaving_join'::jsonb ->> 'player_id') as leaving_player_id \gset
select public.leave_room(:'room_id'::uuid);

select count(*) = 0 as leaving_player_absent
from public.room_players
where room_id = :'room_id'::uuid and id = :'leaving_player_id'::uuid \gset
\if :leaving_player_absent
\else
  \echo 'FAIL: voluntary leave left the player in the roster'
  \quit 1
\endif

select count(*) = 1 as leave_event_recorded
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'player_left'
  and public_payload ->> 'nickname' = 'Wychodzacy' \gset
\if :leave_event_recorded
\else
  \echo 'FAIL: voluntary leave was not recorded in the event history'
  \quit 1
\endif

-- The host can see the public roster and configure it.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.auto_assign_room_players(:'room_id'::uuid);

select count(distinct team_id) = 2 as auto_assignment_is_balanced
from public.room_players
where room_id = :'room_id'::uuid \gset
\if :auto_assignment_is_balanced
\else
  \echo 'FAIL: automatic team assignment did not distribute players across teams'
  \quit 1
\endif

select count(*) = 2 as team_changes_are_journaled
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'player_team_changed' \gset
\if :team_changes_are_journaled
\else
  \echo 'FAIL: team assignment events were not recorded'
  \quit 1
\endif

-- Scores are initialized for new teams and every correction is event-backed.
select team_id as score_team_id
from public.room_players
where room_id = :'room_id'::uuid and nickname = 'Ada' \gset

select score = 0 as initial_score_is_zero
from public.game_scores
where room_id = :'room_id'::uuid and team_id = :'score_team_id'::uuid \gset
\if :initial_score_is_zero
\else
  \echo 'FAIL: new team did not receive an initial zero score'
  \quit 1
\endif

select public.adjust_team_score(
  :'room_id'::uuid, :'score_team_id'::uuid, 3, 'Testowa korekta'
) as score_event_id \gset

select score = 3 as points_were_awarded
from public.game_scores
where room_id = :'room_id'::uuid and team_id = :'score_team_id'::uuid \gset
\if :points_were_awarded
\else
  \echo 'FAIL: score adjustment did not update the scoreboard'
  \quit 1
\endif

select public.adjust_team_score(
  :'room_id'::uuid,
  :'score_team_id'::uuid,
  -3,
  'Cofnięcie błędnej korekty',
  :'score_event_id'::bigint
) as score_reversal_event_id \gset

select score = 0 as score_event_was_reversed
from public.game_scores
where room_id = :'room_id'::uuid and team_id = :'score_team_id'::uuid \gset
\if :score_event_was_reversed
\else
  \echo 'FAIL: score reversal did not restore the previous total'
  \quit 1
\endif

select public.adjust_team_score(
  :'room_id'::uuid, :'score_team_id'::uuid, 2, 'Punkty do testu tablicy'
) as final_score_event_id \gset

-- Changing host mode/capacity must preserve assignments if team count is unchanged.
select public.update_room_configuration(
  :'room_id'::uuid, 10, 2, 'pan-presja', 'gentleman'
);
select count(*) = 2 as configuration_preserved_team_assignments
from public.room_players
where room_id = :'room_id'::uuid and team_id is not null \gset
\if :configuration_preserved_team_assignments
\else
  \echo 'FAIL: editing non-team settings unexpectedly cleared team assignments'
  \quit 1
\endif

select (
  select host_mode = 'pan-presja' and host_persona = 'gentleman' and max_players = 10
  from public.room_public_state where room_id = :'room_id'::uuid
) as public_configuration_updated \gset
\if :public_configuration_updated
\else
  \echo 'FAIL: public room configuration did not update'
  \quit 1
\endif

-- Private role/word data belongs in private_player_state, not the public roster.
select public.set_player_private_state(
  :'room_id'::uuid,
  :'player_one_id'::uuid,
  'role',
  '{"role":"secret","word":"TAJNE-HASLO"}'::jsonb
);

select public.record_public_event(
  :'room_id'::uuid,
  'lobby_ready',
  '{"message":"Wszyscy gracze przypisani"}'::jsonb,
  null
);

select public.set_room_status(:'room_id'::uuid, 'in_progress');

-- Usta Usta stores the prompt privately, starts a server clock and awards points atomically.
select public.assign_player_team(:'room_id'::uuid, :'player_two_id'::uuid, :'score_team_id'::uuid);
select public.create_usta_usta_round(
  :'room_id'::uuid,
  :'score_team_id'::uuid,
  :'player_one_id'::uuid,
  :'player_two_id'::uuid,
  'Kot goni psa',
  array['Kot','goni','psa']::text[]
) as usta_created \gset
select (:'usta_created'::jsonb ->> 'id') as usta_round_id \gset
select (public.get_active_usta_usta_round(:'room_id'::uuid) ->> 'prompt') = 'Kot goni psa'
  as host_can_restore_private_usta_prompt \gset
\if :host_can_restore_private_usta_prompt
\else
  \echo 'FAIL: host could not restore active Usta Usta round after reload'
  \quit 1
\endif
select not has_table_privilege(current_user, 'public.usta_usta_rounds', 'SELECT')
  as usta_round_table_is_private \gset
\if :usta_round_table_is_private
\else
  \echo 'FAIL: authenticated user can directly read private Usta Usta prompts'
  \quit 1
\endif
select (public.submit_usta_usta_guess(:'usta_round_id'::uuid, 0, 'KOT')->>'accepted')::boolean
  as usta_correct_guess_accepted \gset
\if :usta_correct_guess_accepted
\else
  \echo 'FAIL: correct Usta Usta word was not accepted'
  \quit 1
\endif
select (public.submit_usta_usta_guess(:'usta_round_id'::uuid, 1, 'kot')->>'accepted')::boolean = false
  as usta_duplicate_guess_rejected \gset
\if :usta_duplicate_guess_rejected
\else
  \echo 'FAIL: duplicate Usta Usta word was scored twice'
  \quit 1
\endif
select score = 3 as usta_score_and_scoreboard_are_atomic
from public.game_scores
where room_id = :'room_id'::uuid and team_id = :'score_team_id'::uuid \gset
\if :usta_score_and_scoreboard_are_atomic
\else
  \echo 'FAIL: Usta Usta point was not atomically added to the scoreboard'
  \quit 1
\endif
select (public.complete_usta_usta_round(:'usta_round_id'::uuid, 1)->>'status') = 'completed'
  as usta_round_completed \gset
\if :usta_round_completed
\else
  \echo 'FAIL: Usta Usta round did not complete'
  \quit 1
\endif

-- Rewolwer persists alternating attempts while keeping the secret word private.
select id as revolver_team_two_id from public.teams
where room_id=:'room_id'::uuid and id<>:'score_team_id'::uuid
order by sort_order limit 1 \gset
select public.assign_player_team(:'room_id'::uuid, :'player_two_id'::uuid, :'revolver_team_two_id'::uuid);

-- Szpieg deals exactly one hidden role and keeps the location out of public events.
select public.create_szpieg_round(:'room_id'::uuid, 'Stacja kolejowa', 5) as szpieg_created \gset
select (:'szpieg_created'::jsonb ->> 'id') as szpieg_round_id \gset
select (public.get_active_szpieg_round(:'room_id'::uuid)->>'location') = 'Stacja kolejowa'
  as host_can_restore_szpieg_location \gset
\if :host_can_restore_szpieg_location
\else
  \echo 'FAIL: host could not restore active Szpieg location'
  \quit 1
\endif
select cardinality(array(select jsonb_array_elements_text(public.get_active_szpieg_round(:'room_id'::uuid)->'player_ids'))) = 2
  as szpieg_roster_persisted \gset
\if :szpieg_roster_persisted
\else
  \echo 'FAIL: Szpieg roster snapshot was not persisted'
  \quit 1
\endif
select not exists (
  select 1 from public.game_events
  where room_id=:'room_id'::uuid and event_type like 'szpieg_%'
    and (public_payload ? 'location' or public_payload ? 'spy_player_id' or public_payload ? 'player_ids')
) as szpieg_public_events_do_not_leak_secrets \gset
\if :szpieg_public_events_do_not_leak_secrets
\else
  \echo 'FAIL: Szpieg public event exposed a secret field'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $szpieg_host_gate$
begin
  begin
    perform public.get_active_szpieg_round(current_setting('test.room_id')::uuid);
    raise exception 'FAIL: non-host read Szpieg secret state';
  exception when others then
    if sqlerrm <> 'HOST_ONLY' then raise; end if;
  end;
end;
$szpieg_host_gate$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select not has_table_privilege(current_user, 'public.szpieg_rounds', 'SELECT')
  as szpieg_secret_table_is_private \gset
\if :szpieg_secret_table_is_private
\else
  \echo 'FAIL: authenticated user can directly read private Szpieg roles'
  \quit 1
\endif
select not (public.get_active_szpieg_round(:'room_id'::uuid)->>'spy_player_id') is null
  as szpieg_exactly_one_role_stored \gset
\if :szpieg_exactly_one_role_stored
\else
  \echo 'FAIL: Szpieg role was not assigned'
  \quit 1
\endif
select (public.get_active_szpieg_round(:'room_id'::uuid)->>'spy_player_id') as szpieg_spy_id \gset
select public.record_szpieg_activity(:'szpieg_round_id'::uuid, 'question', null, 'Co można tu robić?');
select team_id as szpieg_spy_team_id from public.room_players where id=:'szpieg_spy_id'::uuid \gset
select id as szpieg_opponent_team_id from public.teams
  where room_id=:'room_id'::uuid and id<>:'szpieg_spy_team_id'::uuid order by sort_order limit 1 \gset
select score as szpieg_opponent_score_before from public.game_scores
  where room_id=:'room_id'::uuid and team_id=:'szpieg_opponent_team_id'::uuid \gset
select (public.resolve_szpieg_attempt(
  :'szpieg_round_id'::uuid,'spy_guess',:'szpieg_spy_id'::uuid,'Zupełnie inna lokalizacja',null
)->>'correct')='false' as szpieg_wrong_guess_loses \gset
\if :szpieg_wrong_guess_loses
\else
  \echo 'FAIL: wrong Szpieg location guess was not marked as a loss'
  \quit 1
\endif
select exists (
  select 1 from public.game_events
  where room_id=:'room_id'::uuid and event_type='szpieg_activity'
    and public_payload->>'content'='Zupełnie inna lokalizacja'
) as szpieg_attempt_is_publicly_logged \gset
\if :szpieg_attempt_is_publicly_logged
\else
  \echo 'FAIL: Szpieg attempt was not recorded'
  \quit 1
\endif
select (public.get_active_szpieg_round(:'room_id'::uuid)->>'status')='completed'
  as szpieg_round_completed \gset
\if :szpieg_round_completed
\else
  \echo 'FAIL: Szpieg round did not complete after a resolved attempt'
  \quit 1
\endif
select (select score from public.game_scores
  where room_id=:'room_id'::uuid and team_id=:'szpieg_opponent_team_id'::uuid)
  = (:'szpieg_opponent_score_before'::integer + 5)
  as szpieg_winner_receives_five_points \gset
\if :szpieg_winner_receives_five_points
\else
  \echo 'FAIL: winning Szpieg team did not receive exactly five points'
  \quit 1
\endif
select exists (
  select 1 from public.game_events where room_id=:'room_id'::uuid
    and event_type='szpieg_round_completed'
    and public_payload ? 'spy_player_id' and public_payload ? 'location'
    and public_payload ? 'winner_team_id'
) as szpieg_reveals_only_after_resolution \gset
\if :szpieg_reveals_only_after_resolution
\else
  \echo 'FAIL: resolved Szpieg round did not publish its final reveal'
  \quit 1
\endif


-- A wrong suspect identification also loses the identifying team. The spy's team wins.
select (public.create_szpieg_round(:'room_id'::uuid,'Druga lokalizacja',5)->>'id') as szpieg_round_two_id \gset
select (public.get_active_szpieg_round(:'room_id'::uuid)->>'spy_player_id') as szpieg_spy_two_id \gset
select id as szpieg_nonspy_two_id from public.room_players
  where room_id=:'room_id'::uuid and id<>:'szpieg_spy_two_id'::uuid
  order by joined_at,id limit 1 \gset
select team_id as szpieg_spy_two_team_id from public.room_players
  where id=:'szpieg_spy_two_id'::uuid \gset
select score as szpieg_spy_two_score_before from public.game_scores
  where room_id=:'room_id'::uuid and team_id=:'szpieg_spy_two_team_id'::uuid \gset
do $szpieg_identification_threshold$
declare
  v_round public.szpieg_rounds%rowtype;
  v_actor uuid;
  v_rejected boolean := false;
begin
  select * into v_round from public.szpieg_rounds
    where room_id=current_setting('test.room_id')::uuid order by round_number desc limit 1;
  select id into v_actor from public.room_players
    where id=any(v_round.player_ids) and id<>v_round.spy_player_id order by id limit 1;
  begin
    perform public.resolve_szpieg_attempt(v_round.id,'spy_identification',v_actor,null,v_actor);
  exception when others then
    v_rejected := sqlerrm like 'SZPIEG_IDENTIFICATION_LOCKED:%';
  end;
  if not v_rejected then raise exception 'FAIL: Szpieg identification was not locked before five questions'; end if;
end;
$szpieg_identification_threshold$;
select public.record_szpieg_activity(:'szpieg_round_two_id'::uuid,'question',null,'Pytanie numer jeden');
select public.record_szpieg_activity(:'szpieg_round_two_id'::uuid,'question',null,'Pytanie numer dwa');
select public.record_szpieg_activity(:'szpieg_round_two_id'::uuid,'question',null,'Pytanie numer trzy');
select public.record_szpieg_activity(:'szpieg_round_two_id'::uuid,'question',null,'Pytanie numer cztery');
do $szpieg_four_question_gate$
declare
  v_round public.szpieg_rounds%rowtype;
  v_actor uuid;
  v_rejected boolean := false;
begin
  select * into v_round from public.szpieg_rounds
    where room_id=current_setting('test.room_id')::uuid order by round_number desc limit 1;
  select id into v_actor from public.room_players
    where id=any(v_round.player_ids) and id<>v_round.spy_player_id order by id limit 1;
  begin
    perform public.resolve_szpieg_attempt(v_round.id,'spy_identification',v_actor,null,v_actor);
  exception when others then
    v_rejected := sqlerrm like 'SZPIEG_IDENTIFICATION_LOCKED:5%';
  end;
  if not v_rejected then raise exception 'FAIL: Szpieg identification unlocked after only four questions'; end if;
end;
$szpieg_four_question_gate$;
select public.record_szpieg_activity(:'szpieg_round_two_id'::uuid,'question',null,'Pytanie numer pięć');
select (public.resolve_szpieg_attempt(
  :'szpieg_round_two_id'::uuid,'spy_identification',:'szpieg_nonspy_two_id'::uuid,null,:'szpieg_nonspy_two_id'::uuid
)->>'correct')='false' as szpieg_wrong_identification_loses \gset
\if :szpieg_wrong_identification_loses
\else
  \echo 'FAIL: wrong suspect identification was not marked as a loss'
  \quit 1
\endif
select (select score from public.game_scores
  where room_id=:'room_id'::uuid and team_id=:'szpieg_spy_two_team_id'::uuid)
  = (:'szpieg_spy_two_score_before'::integer + 5)
  as szpieg_spy_team_wins_wrong_identification \gset
\if :szpieg_spy_team_wins_wrong_identification
\else
  \echo 'FAIL: spy team did not receive five points after wrong identification'
  \quit 1
\endif

select public.create_revolver_round(
  :'room_id'::uuid, :'score_team_id'::uuid, :'revolver_team_two_id'::uuid,
  :'player_one_id'::uuid, :'player_two_id'::uuid, 'rewolwer'
) as revolver_created \gset
select (:'revolver_created'::jsonb ->> 'id') as revolver_round_id \gset
select (public.get_active_revolver_round(:'room_id'::uuid) ->> 'secret_word') = 'rewolwer'
  as host_can_restore_revolver_secret \gset
\if :host_can_restore_revolver_secret
\else
  \echo 'FAIL: host could not restore active Rewolwer round'
  \quit 1
\endif
select not has_table_privilege(current_user, 'public.revolver_rounds', 'SELECT')
  as revolver_secret_table_is_private \gset
\if :revolver_secret_table_is_private
\else
  \echo 'FAIL: authenticated user can directly read private Rewolwer secret words'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $revolver_host_gate$
declare rejected boolean := false;
begin
  begin
    perform public.get_active_revolver_round(current_setting('test.room_id')::uuid);
  exception when others then
    rejected := sqlerrm = 'HOST_ONLY';
  end;
  if not rejected then raise exception 'FAIL: non-host could read the Rewolwer secret through RPC'; end if;
end;
$revolver_host_gate$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.submit_revolver_guess(:'revolver_round_id'::uuid,0,'pistolet') as revolver_missed \gset
select (:'revolver_missed'::jsonb ->> 'correct')::boolean = false
  and (:'revolver_missed'::jsonb ->> 'active_team_index')::integer = 1
  as revolver_wrong_guess_advances_turn \gset
\if :revolver_wrong_guess_advances_turn
\else
  \echo 'FAIL: incorrect Rewolwer guess did not advance to the other team'
  \quit 1
\endif
select public.submit_revolver_guess(:'revolver_round_id'::uuid,1,'REWOLWER') as revolver_won \gset
select (:'revolver_won'::jsonb ->> 'correct')::boolean
  as revolver_correct_guess_wins \gset
\if :revolver_correct_guess_wins
\else
  \echo 'FAIL: correct Rewolwer guess did not end the round'
  \quit 1
\endif
select (:'revolver_won'::jsonb ->> 'winner_team_id')::uuid = :'revolver_team_two_id'::uuid
  and (:'revolver_won'::jsonb ->> 'status') = 'completed'
  and (:'revolver_won'::jsonb ->> 'attempt_count')::integer = 2
  as revolver_winner_and_attempts_persisted \gset
\if :revolver_winner_and_attempts_persisted
\else
  \echo 'FAIL: Rewolwer winner or attempt count was not persisted'
  \quit 1
\endif
select (public.get_active_revolver_round(:'room_id'::uuid) ->> 'status') = 'completed'
  and (public.get_active_revolver_round(:'room_id'::uuid) ->> 'winner_team_id')::uuid = :'revolver_team_two_id'::uuid
  as revolver_completed_result_restores_after_reload \gset
\if :revolver_completed_result_restores_after_reload
\else
  \echo 'FAIL: completed Rewolwer result was not restored after reload'
  \quit 1
\endif

-- Gra Nerda keeps cumulative team clocks, accepts only unique answers and passes turns on correct answers.
select public.create_nerd_round(
  :'room_id'::uuid, :'score_team_id'::uuid, :'revolver_team_two_id'::uuid,
  'Wymień planety Układu Słonecznego'
) as nerd_created \gset
select (:'nerd_created'::jsonb ->> 'id') as nerd_round_id \gset
select (public.get_active_nerd_round(:'room_id'::uuid) ->> 'question') = 'Wymień planety Układu Słonecznego'
  as nerd_question_restores_after_reload \gset
\if :nerd_question_restores_after_reload
\else
  \echo 'FAIL: Gra Nerda question did not restore after reload'
  \quit 1
\endif
select (public.submit_nerd_answer(:'nerd_round_id'::uuid,0,'Pluton',false)->>'accepted')::boolean = false
  and (public.get_active_nerd_round(:'room_id'::uuid)->>'active_team_index')::integer = 0
  as nerd_wrong_answer_keeps_turn \gset
\if :nerd_wrong_answer_keeps_turn
\else
  \echo 'FAIL: incorrect Gra Nerda answer passed the turn'
  \quit 1
\endif
select public.submit_nerd_answer(:'nerd_round_id'::uuid,1,'Mars',true) as nerd_correct \gset
select (:'nerd_correct'::jsonb ->> 'accepted')::boolean
  and (:'nerd_correct'::jsonb ->> 'active_team_index')::integer = 1
  as nerd_correct_answer_passes_turn \gset
\if :nerd_correct_answer_passes_turn
\else
  \echo 'FAIL: correct Gra Nerda answer did not pass the turn'
  \quit 1
\endif
select public.submit_nerd_answer(:'nerd_round_id'::uuid,2,'MARS',true) as nerd_duplicate \gset
select (:'nerd_duplicate'::jsonb ->> 'accepted')::boolean = false
  and (:'nerd_duplicate'::jsonb ->> 'active_team_index')::integer = 1
  as nerd_duplicate_answer_does_not_pass_turn \gset
\if :nerd_duplicate_answer_does_not_pass_turn
\else
  \echo 'FAIL: duplicate Gra Nerda answer was accepted or passed the turn'
  \quit 1
\endif
select public.submit_nerd_answer(:'nerd_round_id'::uuid,3,'Wenus',true) as nerd_second_correct \gset
select (:'nerd_second_correct'::jsonb ->> 'accepted')::boolean
  and (:'nerd_second_correct'::jsonb ->> 'active_team_index')::integer = 0
  and (:'nerd_second_correct'::jsonb ->> 'attempt_count')::integer = 3
  as nerd_team_clocks_alternate \gset
\if :nerd_team_clocks_alternate
\else
  \echo 'FAIL: Gra Nerda clock turns did not alternate correctly'
  \quit 1
\endif
select not has_table_privilege(current_user, 'public.nerd_rounds', 'SELECT')
  as nerd_round_table_is_private \gset
\if :nerd_round_table_is_private
\else
  \echo 'FAIL: authenticated user can directly read private Gra Nerda round state'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $nerd_host_gate$
declare rejected boolean := false;
begin
  begin
    perform public.get_active_nerd_round(current_setting('test.room_id')::uuid);
  exception when others then
    rejected := sqlerrm = 'HOST_ONLY';
  end;
  if not rejected then raise exception 'FAIL: non-host could read Gra Nerda round state'; end if;
end;
$nerd_host_gate$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);





-- The card bank/history are private; hosts deal a card into one player's existing private state.
select not has_table_privilege(current_user, 'public.merlin_card_bank', 'SELECT')
  as merlin_bank_is_private \gset
\if :merlin_bank_is_private
\else
  \echo 'FAIL: authenticated role can read the private Merlin card bank'
  \quit 1
\endif

select not has_table_privilege(current_user, 'public.merlin_room_card_draws', 'SELECT')
  as merlin_history_is_private \gset
\if :merlin_history_is_private
\else
  \echo 'FAIL: authenticated role can read the private Merlin draw history'
  \quit 1
\endif

select public.deal_merlin_card(:'room_id'::uuid, :'player_one_id'::uuid) as merlin_draw_1 \gset
select public.deal_merlin_card(:'room_id'::uuid, :'player_one_id'::uuid) as merlin_draw_2 \gset
select public.deal_merlin_card(:'room_id'::uuid, :'player_one_id'::uuid) as merlin_draw_3 \gset

select (
  select count(*) = 3
    and count(distinct card_key) = 3
    and count(distinct cycle_number) = 1
  from public.merlin_room_card_draws
  where room_id = :'room_id'::uuid
) as first_cycle_has_three_unique_cards \gset
\if :first_cycle_has_three_unique_cards
\else
  \echo 'FAIL: Merlin deck repeated a card before the first cycle was exhausted'
  \quit 1
\endif

select (:'merlin_draw_3'::jsonb ->> 'cards_remaining')::integer = 0
  as first_cycle_is_exhausted \gset
\if :first_cycle_is_exhausted
\else
  \echo 'FAIL: Merlin deck did not report exhaustion after using all cards'
  \quit 1
\endif

select public.deal_merlin_card(:'room_id'::uuid, :'player_one_id'::uuid) as merlin_draw_4 \gset
select (
  (:'merlin_draw_4'::jsonb ->> 'cycle_number')::integer = 2
  and (:'merlin_draw_4'::jsonb ->> 'cards_remaining')::integer = 2
) as second_cycle_starts_only_after_exhaustion \gset
\if :second_cycle_starts_only_after_exhaustion
\else
  \echo 'FAIL: Merlin deck started a new cycle before or after the expected point'
  \quit 1
\endif

select count(*) = 4
  and count(*) filter (where cycle_number = 1) = 3
  and count(*) filter (where cycle_number = 2) = 1
  as card_draw_history_is_persisted
from public.merlin_room_card_draws
where room_id = :'room_id'::uuid \gset

select count(*) = 4
  and bool_and(not (public_payload ? 'character'))
  and bool_and(not (public_payload ? 'forbidden_words'))
  as public_merlin_events_hide_card_content
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'merlin_card_dealt' \gset
\if :public_merlin_events_hide_card_content
\else
  \echo 'FAIL: public Merlin events leaked a character or forbidden word'
  \quit 1
\endif
\if :card_draw_history_is_persisted
\else
  \echo 'FAIL: Merlin card draw history is incomplete'
  \quit 1
\endif

-- Only the assigned describer can read the card and its three forbidden words.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select (
  private_kind = 'merlin-monro-card'
  and private_payload ->> 'character' is not null
  and jsonb_array_length(private_payload -> 'forbidden_words') = 3
) as assigned_player_can_read_merlin_card
from public.private_player_state
where player_id = :'player_one_id'::uuid \gset
\if :assigned_player_can_read_merlin_card
\else
  \echo 'FAIL: assigned describer could not read their own Merlin card'
  \quit 1
\endif

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
select count(*) = 0 as other_player_cannot_read_merlin_card
from public.private_player_state
where player_id = :'player_one_id'::uuid \gset
\if :other_player_cannot_read_merlin_card
\else
  \echo 'FAIL: another player can read the describer's private Merlin card'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

-- AI generation is host-only, private and permanently de-duplicated by name and aliases.
select not has_table_privilege(current_user, 'public.merlin_ai_cards', 'SELECT')
  as merlin_ai_cards_are_private \gset
\if :merlin_ai_cards_are_private
\else
  \echo 'FAIL: authenticated role can read private AI-generated cards'
  \quit 1
\endif

select not has_table_privilege(current_user, 'public.merlin_ai_card_names', 'SELECT')
  as merlin_ai_names_are_private \gset
\if :merlin_ai_names_are_private
\else
  \echo 'FAIL: authenticated role can read private AI-generated card names'
  \quit 1
\endif

select public.begin_merlin_ai_generation(:'room_id'::uuid) as ai_generation_context \gset
select jsonb_typeof(:'ai_generation_context'::jsonb -> 'used_names') = 'array'
  as ai_context_contains_used_names \gset
\if :ai_context_contains_used_names
\else
  \echo 'FAIL: AI generation context did not return a list of used names'
  \quit 1
\endif

select public.save_merlin_ai_generated_card(
  :'room_id'::uuid,
  :'player_one_id'::uuid,
  'Postać AI do testów',
  'fictional_character',
  array['Alias testowy', 'Inny przydomek'],
  array['tabu alpha', 'tabu beta', 'tabu gamma']
) as ai_card_saved \gset
select (:'ai_card_saved'::jsonb ->> 'generated_count')::integer = 1
  as ai_card_saved_and_counted \gset
\if :ai_card_saved_and_counted
\else
  \echo 'FAIL: AI-generated card was not saved and counted'
  \quit 1
\endif

select count(*) = 0 as host_cannot_read_merlin_answer
from public.private_player_state
where player_id = :'player_one_id'::uuid \gset
\if :host_cannot_read_merlin_answer
\else
  \echo 'FAIL: host can directly read the describer private Merlin card'
  \quit 1
\endif

-- The primary name cannot return later under one of its aliases.
select set_config('test.room_id', :'room_id', true);
select set_config('test.player_id', :'player_one_id', true);
do $aidedupe$
declare
  duplicate_was_rejected boolean := false;
begin
  begin
    perform public.save_merlin_ai_generated_card(
      current_setting('test.room_id')::uuid,
      current_setting('test.player_id')::uuid,
      'Alias testowy',
      'fictional_character',
      array[]::text[],
      array['tabu delta', 'tabu epsilon', 'tabu zeta']
    );
  exception when others then
    duplicate_was_rejected := sqlerrm = 'MERLIN_DUPLICATE_CHARACTER';
  end;
  if not duplicate_was_rejected then
    raise exception 'FAIL: an existing card alias was accepted as a new character';
  end if;
end;
$aidedupe$;

-- A private card reaches only the assigned player; the public journal contains no answer or taboo words.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select (
  private_kind = 'merlin-monro-card'
  and private_payload ->> 'character' = 'Postać AI do testów'
  and jsonb_array_length(private_payload -> 'forbidden_words') = 3
) as ai_card_visible_to_assigned_player
from public.private_player_state
where player_id = :'player_one_id'::uuid \gset
\if :ai_card_visible_to_assigned_player
\else
  \echo 'FAIL: the assigned player could not read their AI card'
  \quit 1
\endif

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
select count(*) = 0 as ai_card_hidden_from_other_player
from public.private_player_state
where player_id = :'player_one_id'::uuid \gset
\if :ai_card_hidden_from_other_player
\else
  \echo 'FAIL: another player could read the AI card'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select count(*) = 1
  and bool_and(not (public_payload ? 'character'))
  and bool_and(not (public_payload ? 'forbidden_words'))
  as ai_card_event_hides_secret_content
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'merlin_ai_card_generated' \gset
\if :ai_card_event_hides_secret_content
\else
  \echo 'FAIL: public AI card event contains private card content'
  \quit 1
\endif

-- Exercise a complete Merlin turn: shared team pair, persisted timer, AI cards and provisional outcomes.
select public.assign_player_team(
  :'room_id'::uuid, :'player_two_id'::uuid, :'score_team_id'::uuid
);

select public.create_merlin_turn(
  :'room_id'::uuid,
  :'score_team_id'::uuid,
  :'player_one_id'::uuid,
  :'player_two_id'::uuid,
  60000
) as created_merlin_turn \gset
select (:'created_merlin_turn'::jsonb ->> 'turn_id') as merlin_turn_id \gset
select set_config('test.turn_id', :'merlin_turn_id', true);

select (:'created_merlin_turn'::jsonb ->> 'status') = 'ready'
  and (:'created_merlin_turn'::jsonb ->> 'revision')::integer = 0
  as merlin_turn_initial_state \gset
\if :merlin_turn_initial_state
\else
  \echo 'FAIL: Merlin turn was not created in ready state'
  \quit 1
\endif

-- Only one live turn can exist in the room at a time.
select set_config('test.team_id', :'score_team_id', true);
select set_config('test.describer_id', :'player_one_id', true);
select set_config('test.guesser_id', :'player_two_id', true);
do $merlinone$
declare
  duplicate_turn_rejected boolean := false;
begin
  begin
    perform public.create_merlin_turn(
      current_setting('test.room_id')::uuid,
      current_setting('test.team_id')::uuid,
      current_setting('test.describer_id')::uuid,
      current_setting('test.guesser_id')::uuid,
      60000
    );
  exception when others then
    duplicate_turn_rejected := sqlerrm = 'MERLIN_TURN_ALREADY_ACTIVE';
  end;
  if not duplicate_turn_rejected then
    raise exception 'FAIL: a second active Merlin turn was allowed in the same room';
  end if;
end;
$merlinone$;

-- A normal player must not be able to start or score the host-controlled turn.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $merlingate$
declare
  start_rejected boolean := false;
  score_rejected boolean := false;
begin
  begin
    perform public.transition_merlin_turn(
      current_setting('test.turn_id')::uuid, 'start', 0
    );
  exception when others then
    start_rejected := sqlerrm = 'HOST_ONLY';
  end;
  begin
    perform public.resolve_merlin_current_card(
      current_setting('test.turn_id')::uuid, 0, 'correct'
    );
  exception when others then
    score_rejected := sqlerrm = 'HOST_ONLY';
  end;
  if not start_rejected or not score_rejected then
    raise exception 'FAIL: non-host could control or score a Merlin turn';
  end if;
end;
$merlingate$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

-- Generate and deliver the first card before the timer starts.
select public.begin_merlin_ai_turn_generation(
  :'room_id'::uuid, :'merlin_turn_id'::uuid, :'player_one_id'::uuid
) as turn_generation_context_1;

select public.save_merlin_ai_turn_card(
  :'room_id'::uuid,
  :'merlin_turn_id'::uuid,
  :'player_one_id'::uuid,
  'Postać do poprawnej odpowiedzi',
  'fictional_character',
  array['Alias poprawnej'],
  array['zakaz poprawna 1', 'zakaz poprawna 2', 'zakaz poprawna 3']
) as merlin_turn_card_1 \gset
select (:'merlin_turn_card_1'::jsonb ->> 'turn_revision')::integer as merlin_revision \gset

select public.transition_merlin_turn(
  :'merlin_turn_id'::uuid, 'start', :merlin_revision
) as merlin_started \gset
select (:'merlin_started'::jsonb ->> 'revision')::integer as merlin_revision \gset
select public.transition_merlin_turn(
  :'merlin_turn_id'::uuid, 'pause', :merlin_revision
) as merlin_paused \gset
select (:'merlin_paused'::jsonb ->> 'revision')::integer as merlin_revision \gset
select public.transition_merlin_turn(
  :'merlin_turn_id'::uuid, 'resume', :merlin_revision
) as merlin_resumed \gset
select (:'merlin_resumed'::jsonb ->> 'revision')::integer as merlin_revision \gset

select public.resolve_merlin_current_card(
  :'merlin_turn_id'::uuid, :merlin_revision, 'correct'
) as merlin_resolved_1 \gset
select (:'merlin_resolved_1'::jsonb ->> 'revision')::integer as merlin_revision \gset
select (:'merlin_resolved_1'::jsonb ->> 'delta')::integer = 1
  and (:'merlin_resolved_1'::jsonb ->> 'score')::integer = 3
  as merlin_correct_answer_awards_one_point \gset
\if :merlin_correct_answer_awards_one_point
\else
  \echo 'FAIL: correct Merlin answer did not award exactly one provisional point'
  \quit 1
\endif

-- An outdated revision must not resolve or score the same card a second time.
do $merlinrevision$
declare
  stale_revision_rejected boolean := false;
begin
  begin
    perform public.resolve_merlin_current_card(
      current_setting('test.turn_id')::uuid, 4, 'correct'
    );
  exception when others then
    stale_revision_rejected := sqlerrm = 'REVISION_CONFLICT';
  end;
  if not stale_revision_rejected then
    raise exception 'FAIL: resolving the same Merlin card twice was not blocked';
  end if;
end;
$merlinrevision$;

select public.begin_merlin_ai_turn_generation(
  :'room_id'::uuid, :'merlin_turn_id'::uuid, :'player_one_id'::uuid
) as turn_generation_context_2;

select public.save_merlin_ai_turn_card(
  :'room_id'::uuid,
  :'merlin_turn_id'::uuid,
  :'player_one_id'::uuid,
  'Postać do tabu',
  'real_person',
  array['Alias tabu'],
  array['zakaz tabu 1', 'zakaz tabu 2', 'zakaz tabu 3']
) as merlin_turn_card_2 \gset
select (:'merlin_turn_card_2'::jsonb ->> 'turn_revision')::integer as merlin_revision \gset
select public.resolve_merlin_current_card(
  :'merlin_turn_id'::uuid, :merlin_revision, 'foul'
) as merlin_resolved_2 \gset
select (:'merlin_resolved_2'::jsonb ->> 'revision')::integer as merlin_revision \gset
select (:'merlin_resolved_2'::jsonb ->> 'delta')::integer = -1
  and (:'merlin_resolved_2'::jsonb ->> 'score')::integer = 2
  as merlin_foul_subtracts_one_point \gset
\if :merlin_foul_subtracts_one_point
\else
  \echo 'FAIL: Merlin foul did not subtract exactly one provisional point'
  \quit 1
\endif

select public.begin_merlin_ai_turn_generation(
  :'room_id'::uuid, :'merlin_turn_id'::uuid, :'player_one_id'::uuid
) as turn_generation_context_3;

select public.save_merlin_ai_turn_card(
  :'room_id'::uuid,
  :'merlin_turn_id'::uuid,
  :'player_one_id'::uuid,
  'Postać do pasa',
  'fictional_character',
  array['Alias pasa'],
  array['zakaz pas 1', 'zakaz pas 2', 'zakaz pas 3']
) as merlin_turn_card_3 \gset
select (:'merlin_turn_card_3'::jsonb ->> 'turn_revision')::integer as merlin_revision \gset
select public.resolve_merlin_current_card(
  :'merlin_turn_id'::uuid, :merlin_revision, 'skip'
) as merlin_resolved_3 \gset
select (:'merlin_resolved_3'::jsonb ->> 'revision')::integer as merlin_revision \gset
select (:'merlin_resolved_3'::jsonb ->> 'delta')::integer = -1
  and (:'merlin_resolved_3'::jsonb ->> 'score')::integer = 1
  as merlin_skip_subtracts_one_point \gset
\if :merlin_skip_subtracts_one_point
\else
  \echo 'FAIL: Merlin skip did not subtract exactly one provisional point'
  \quit 1
\endif

select public.transition_merlin_turn(
  :'merlin_turn_id'::uuid, 'complete', :merlin_revision
) as merlin_turn_completed \gset
select (:'merlin_turn_completed'::jsonb ->> 'status') = 'completed'
  as merlin_turn_can_complete \gset
\if :merlin_turn_can_complete
\else
  \echo 'FAIL: Merlin turn did not complete successfully'
  \quit 1
\endif

select (
  select status = 'completed'
    and revision = 10
    and current_card_id is null
    and timer_started_at is null
  from public.merlin_turns
  where id = :'merlin_turn_id'::uuid
) as merlin_turn_final_snapshot_valid \gset
\if :merlin_turn_final_snapshot_valid
\else
  \echo 'FAIL: Merlin turn final snapshot or revision is invalid'
  \quit 1
\endif

select count(*) = 3
  and count(*) filter (where resolution = 'correct' and score_delta = 1) = 1
  and count(*) filter (where resolution = 'foul' and score_delta = -1) = 1
  and count(*) filter (where resolution = 'skip' and score_delta = -1) = 1
  as merlin_card_outcomes_are_persisted
from public.merlin_ai_cards
where turn_id = :'merlin_turn_id'::uuid \gset
\if :merlin_card_outcomes_are_persisted
\else
  \echo 'FAIL: Merlin answer adjudications were not persisted'
  \quit 1
\endif

-- Generic host correction and reversal remain functional below zero.
select public.adjust_team_score(
  :'room_id'::uuid, :'score_team_id'::uuid, -2, 'Test zejścia poniżej zera'
) as negative_score_event_id \gset
select score = -1 as score_can_be_negative_for_game_penalties
from public.game_scores
where room_id = :'room_id'::uuid and team_id = :'score_team_id'::uuid \gset
\if :score_can_be_negative_for_game_penalties
\else
  \echo 'FAIL: the scoreboard did not accept a negative game result'
  \quit 1
\endif

select public.adjust_team_score(
  :'room_id'::uuid,
  :'score_team_id'::uuid,
  2,
  'Cofnięcie korekty poniżej zera',
  :'negative_score_event_id'::bigint
) as negative_score_reversal_event_id;

select score = 1 as negative_score_correction_can_be_reversed
from public.game_scores
where room_id = :'room_id'::uuid and team_id = :'score_team_id'::uuid \gset
\if :negative_score_correction_can_be_reversed
\else
  \echo 'FAIL: a negative score correction could not be reversed'
  \quit 1
\endif

-- Keep a second turn ready so the departure trigger can be tested below, in the existing player-removal scenario.
select public.create_merlin_turn(
  :'room_id'::uuid,
  :'score_team_id'::uuid,
  :'player_one_id'::uuid,
  :'player_two_id'::uuid,
  60000
) as departure_merlin_turn \gset
select (:'departure_merlin_turn'::jsonb ->> 'turn_id') as departure_merlin_turn_id \gset

select count(*) = 1 as room_status_change_is_journaled
from public.game_events
where room_id = :'room_id'::uuid
  and event_type = 'room_status_changed'
  and public_payload ->> 'status' = 'in_progress' \gset
\if :room_status_change_is_journaled
\else
  \echo 'FAIL: room status change event was not recorded'
  \quit 1
\endif

-- A disconnected player can reconnect after the host starts the show.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.join_room(:'pin', 'InnyPseudonim') as rejoin \gset
select (
  (:'rejoin'::jsonb ->> 'ok')::boolean
  and (:'rejoin'::jsonb ->> 'reconnected')::boolean
  and (:'rejoin'::jsonb ->> 'player_id') = :'player_one_id'
  and (:'rejoin'::jsonb ->> 'nickname') = 'Ada'
) as reconnect_keeps_identity \gset
\if :reconnect_keeps_identity
\else
  \echo 'FAIL: player reconnect did not restore the existing identity'
  \quit 1
\endif

-- The player can read their own private assignment, but not another player's.
select count(*) = 1 as own_private_state_visible
from public.private_player_state
where player_id = :'player_one_id'::uuid \gset
\if :own_private_state_visible
\else
  \echo 'FAIL: player cannot read their own private state'
  \quit 1
\endif

select count(*) = 0 as other_private_state_hidden
from public.private_player_state
where player_id = :'player_two_id'::uuid \gset
\if :other_private_state_hidden
\else
  \echo 'FAIL: player can read another player private state'
  \quit 1
\endif

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

-- Give both teams a describer/guesser pair for the Bomba finale.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000005', true);
select public.join_room(:'pin', 'Bomba Ada') as bomba_player_three \gset
select (:'bomba_player_three'::jsonb ->> 'player_id') as bomba_player_three_id \gset
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000006', true);
select public.join_room(:'pin', 'Bomba Olek') as bomba_player_four \gset
select (:'bomba_player_four'::jsonb ->> 'player_id') as bomba_player_four_id \gset
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.assign_player_team(:'room_id'::uuid, :'bomba_player_three_id'::uuid, :'score_team_id'::uuid);
select public.assign_player_team(:'room_id'::uuid, :'bomba_player_four_id'::uuid, :'revolver_team_two_id'::uuid);

-- Bomba snapshots each team's score into independent clocks and keeps the prompt private.
select public.create_bomba_round(
  :'room_id'::uuid, :'score_team_id'::uuid, :'revolver_team_two_id'::uuid,
  0, :'player_one_id'::uuid, :'bomba_player_three_id'::uuid,
  :'player_two_id'::uuid, :'bomba_player_four_id'::uuid, 'Pierwsze haslo'
) as bomba_created \gset
select (:'bomba_created'::jsonb ->> 'id') as bomba_round_id,
       (:'bomba_created'::jsonb ->> 'active_team_index')::integer as bomba_start_index \gset
select (public.get_active_bomba_round(:'room_id'::uuid) ->> 'current_prompt') = 'Pierwsze haslo'
  as host_can_restore_bomba_prompt \gset
\if :host_can_restore_bomba_prompt
\else
  \echo 'FAIL: host could not restore the Bomba prompt after reload'
  \quit 1
\endif
select not has_table_privilege(current_user, 'public.bomba_rounds', 'SELECT')
  as bomba_round_table_is_private \gset
\if :bomba_round_table_is_private
\else
  \echo 'FAIL: authenticated user can directly read private Bomba round state'
  \quit 1
\endif
select (
  select remaining_ms_one = 60000 + greatest(score_one_at_start,0)*1000
    and remaining_ms_two = 60000 + greatest(score_two_at_start,0)*1000
    and active_team_index = case
      when remaining_ms_one > remaining_ms_two then 0
      when remaining_ms_two > remaining_ms_one then 1
      else 0
    end
    and score_one_at_start = (select score from public.game_scores where room_id=:'room_id'::uuid and team_id=:'score_team_id'::uuid)
  from public.bomba_rounds where id=:'bomba_round_id'::uuid
) as bomba_independent_clocks_use_each_frozen_score \gset
\if :bomba_independent_clocks_use_each_frozen_score
\else
  \echo 'FAIL: Bomba duration did not use the frozen score gap'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $bomba_host_gate$
declare rejected boolean := false;
begin
  begin
    perform public.get_active_bomba_round(current_setting('test.room_id')::uuid);
  exception when others then
    rejected := sqlerrm = 'HOST_ONLY';
  end;
  if not rejected then raise exception 'FAIL: non-host could read the Bomba prompt'; end if;
end;
$bomba_host_gate$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.submit_bomba_answer(:'bomba_round_id'::uuid,0,false,null) as bomba_wrong \gset
select (:'bomba_wrong'::jsonb ->> 'accepted')::boolean = false
  and (:'bomba_wrong'::jsonb ->> 'active_team_index')::integer = :'bomba_start_index'::integer
  and (:'bomba_wrong'::jsonb ->> 'prompts_used')::integer = 1
  as bomba_wrong_answer_keeps_bomb_and_prompt \gset
\if :bomba_wrong_answer_keeps_bomb_and_prompt
\else
  \echo 'FAIL: wrong Bomba answer changed the holder or prompt'
  \quit 1
\endif
select public.submit_bomba_answer(:'bomba_round_id'::uuid,1,true,'Drugie haslo') as bomba_passed \gset
select (:'bomba_passed'::jsonb ->> 'accepted')::boolean
  and (:'bomba_passed'::jsonb ->> 'active_team_index')::integer = 1 - :'bomba_start_index'::integer
  and case when :'bomba_start_index'::integer=0 then
    (:'bomba_passed'::jsonb ->> 'remaining_ms_two')::integer =
      (select 60000 + greatest(score_two_at_start,0)*1000 from public.bomba_rounds where id=:'bomba_round_id'::uuid)
    and (:'bomba_passed'::jsonb ->> 'remaining_ms_one')::integer <=
      (select 60000 + greatest(score_one_at_start,0)*1000 from public.bomba_rounds where id=:'bomba_round_id'::uuid)
  else
    (:'bomba_passed'::jsonb ->> 'remaining_ms_one')::integer =
      (select 60000 + greatest(score_one_at_start,0)*1000 from public.bomba_rounds where id=:'bomba_round_id'::uuid)
    and (:'bomba_passed'::jsonb ->> 'remaining_ms_two')::integer <=
      (select 60000 + greatest(score_two_at_start,0)*1000 from public.bomba_rounds where id=:'bomba_round_id'::uuid)
  end
  and (:'bomba_passed'::jsonb ->> 'prompts_used')::integer = 2
  and (:'bomba_passed'::jsonb ->> 'current_prompt') = 'Drugie haslo'
  as bomba_correct_answer_passes_bomb \gset
\if :bomba_correct_answer_passes_bomb
\else
  \echo 'FAIL: correct Bomba answer did not pass the bomb and load a new prompt'
  \quit 1
\endif
select count(*) = 0 as bomba_prompt_not_leaked_to_public_events
from public.game_events
where room_id=:'room_id'::uuid
  and event_type in ('bomba_round_prepared','bomba_passed','bomba_wrong_answer')
  and public_payload ? 'current_prompt' \gset
\if :bomba_prompt_not_leaked_to_public_events
\else
  \echo 'FAIL: private Bomba prompt leaked into the public event stream'
  \quit 1
\endif

-- The receiving team uses its configured first describer; when a team gets the bomb again, the queue advances.
select public.submit_bomba_answer(:'bomba_round_id'::uuid,2,true,'Trzecie haslo') as bomba_returned \gset
select (:'bomba_returned'::jsonb ->> 'accepted')::boolean
  and (:'bomba_returned'::jsonb ->> 'active_team_index')::integer = :'bomba_start_index'::integer
  and case when :'bomba_start_index'::integer=0 then
    (:'bomba_returned'::jsonb ->> 'describer_one_id')::uuid = :'bomba_player_three_id'::uuid
    and (:'bomba_returned'::jsonb ->> 'describer_two_id')::uuid = :'player_two_id'::uuid
  else
    (:'bomba_returned'::jsonb ->> 'describer_two_id')::uuid = :'bomba_player_four_id'::uuid
    and (:'bomba_returned'::jsonb ->> 'describer_one_id')::uuid = :'player_one_id'::uuid
  end
  as bomba_describer_rotates_after_first_turn \gset
\if :bomba_describer_rotates_after_first_turn
\else
  \echo 'FAIL: Bomba did not preserve the first describer and rotate on the next visit'
  \quit 1
\endif
do $bomba_prompt_no_repeat$
declare
  v_round public.bomba_rounds%rowtype;
  v_rejected boolean := false;
begin
  select * into v_round from public.bomba_rounds
    where room_id=current_setting('test.room_id')::uuid order by created_at desc limit 1;
  begin
    perform public.submit_bomba_answer(v_round.id,v_round.revision,true,'Pierwsze haslo');
  exception when others then
    v_rejected := sqlerrm = 'BOMBA_PROMPT_ALREADY_USED';
  end;
  if not v_rejected then raise exception 'FAIL: Bomba accepted a repeated prompt in the same finale'; end if;
end;
$bomba_prompt_no_repeat$;

-- Only the current describer receives the prompt; all other teammates are guessers.
select case when :'bomba_start_index'::integer=0 then :'bomba_player_three_id' else :'bomba_player_four_id' end as bomba_active_describer_id \gset
select case when :'bomba_start_index'::integer=0 then :'player_two_id' else :'player_one_id' end as bomba_inactive_describer_id \gset
select case when :'bomba_start_index'::integer=0 then :'player_one_id' else :'player_two_id' end as bomba_active_guesser_id \gset
select case when :'bomba_start_index'::integer=0 then :'bomba_player_four_id' else :'bomba_player_three_id' end as bomba_inactive_guesser_id \gset
select public.set_player_private_state(
  :'room_id'::uuid, :'bomba_active_describer_id'::uuid, 'bomba',
  '{"role":"describer","prompt":"Trzecie haslo"}'::jsonb
);
select public.set_player_private_state(
  :'room_id'::uuid, :'bomba_active_guesser_id'::uuid, 'bomba',
  '{"role":"guesser"}'::jsonb
);
select public.set_player_private_state(
  :'room_id'::uuid, :'bomba_inactive_describer_id'::uuid, 'none',
  '{}'::jsonb
);
select public.set_player_private_state(
  :'room_id'::uuid, :'bomba_inactive_guesser_id'::uuid, 'bomba',
  '{"role":"guesser"}'::jsonb
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select count(*) = 1 and max(private_payload ->> 'prompt') = 'Trzecie haslo'
  as bomba_prompt_is_private_to_active_describer
from public.private_player_state where player_id=:'bomba_active_describer_id'::uuid \gset
\if :bomba_prompt_is_private_to_active_describer
\else
  \echo 'FAIL: active Bomba describer did not receive their private prompt'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000005', true);
select count(*) = 1 and bool_and(not (private_payload ? 'prompt'))
  as bomba_guesser_does_not_receive_prompt
from public.private_player_state where player_id=:'bomba_active_guesser_id'::uuid \gset
\if :bomba_guesser_does_not_receive_prompt
\else
  \echo 'FAIL: Bomba guesser received the secret prompt'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

-- Gra na P stores a one-minute player turn and keeps the target private to the clue-giver.
select public.create_gra_na_p_round(
  :'room_id'::uuid, :'score_team_id'::uuid, :'player_one_id'::uuid, 'Żółw'
) as gra_na_p_created \gset
select (:'gra_na_p_created'::jsonb ->> 'id') as gra_na_p_round_id \gset
select (public.get_active_gra_na_p_round(:'room_id'::uuid) ->> 'target_word') = 'Żółw'
  as host_can_restore_gra_na_p_target \gset
\if :host_can_restore_gra_na_p_target
\else
  \echo 'FAIL: host could not restore Gra na P target'
  \quit 1
\endif
select public.set_player_private_state(
  :'room_id'::uuid, :'player_one_id'::uuid, 'gra-na-p',
  '{"role":"clue-giver","target_word":"Żółw"}'::jsonb
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select count(*) = 1 and max(private_payload ->> 'target_word') = 'Żółw'
  as gra_na_p_target_is_private_to_clue_giver
from public.private_player_state where player_id=:'player_one_id'::uuid \gset
\if :gra_na_p_target_is_private_to_clue_giver
\else
  \echo 'FAIL: Gra na P clue-giver did not receive private target'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.submit_gra_na_p_event(:'gra_na_p_round_id'::uuid,0,'correct','Pociag') as gra_na_p_correct \gset
select (:'gra_na_p_correct'::jsonb ->> 'correct_count')::integer = 1
  and (:'gra_na_p_correct'::jsonb ->> 'target_word') = 'Pociag'
  as gra_na_p_correct_answer_advances_target \gset
\if :gra_na_p_correct_answer_advances_target
\else
  \echo 'FAIL: Gra na P correct answer did not advance target'
  \quit 1
\endif
select public.submit_gra_na_p_event(:'gra_na_p_round_id'::uuid,1,'forfeit','Pies') as gra_na_p_forfeit \gset
select (:'gra_na_p_forfeit'::jsonb ->> 'forfeited_count')::integer = 1
  and (:'gra_na_p_forfeit'::jsonb ->> 'target_word') = 'Pies'
  as gra_na_p_invalid_clue_forfeits_without_score_penalty \gset
\if :gra_na_p_invalid_clue_forfeits_without_score_penalty
\else
  \echo 'FAIL: Gra na P invalid clue did not replace target without penalty'
  \quit 1
\endif
select count(*) = 0 as gra_na_p_target_not_leaked_to_public_events
from public.game_events
where room_id=:'room_id'::uuid
  and event_type in ('gra_na_p_round_prepared','gra_na_p_correct','gra_na_p_forfeited')
  and public_payload ? 'target_word' \gset
\if :gra_na_p_target_not_leaked_to_public_events
\else
  \echo 'FAIL: Gra na P target leaked into public events'
  \quit 1
\endif


-- Cicho tam stores the target privately and publishes only the timer/score metadata.
select public.create_cicho_tam_round(
  :'room_id'::uuid, :'score_team_id'::uuid, :'player_one_id'::uuid, 'Czerwony Kapturek'
) as cicho_tam_created \gset
select (:'cicho_tam_created'::jsonb ->> 'id') as cicho_tam_round_id \gset
select (public.get_active_cicho_tam_round(:'room_id'::uuid) ->> 'target_text') = 'Czerwony Kapturek'
  as host_can_restore_cicho_tam_target \gset
\if :host_can_restore_cicho_tam_target
\else
  \echo 'FAIL: host could not restore Cicho tam target'
  \quit 1
\endif
select public.set_player_private_state(
  :'room_id'::uuid, :'player_one_id'::uuid, 'cicho-tam',
  '{"role":"actor","target_text":"Czerwony Kapturek"}'::jsonb
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select count(*) = 1 and max(private_payload ->> 'target_text') = 'Czerwony Kapturek'
  as cicho_tam_target_is_private_to_actor
from public.private_player_state where player_id=:'player_one_id'::uuid \gset
\if :cicho_tam_target_is_private_to_actor
\else
  \echo 'FAIL: Cicho tam actor did not receive private target'
  \quit 1
\endif
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.submit_cicho_tam_correct(:'cicho_tam_round_id'::uuid,0,'Królowa Śniegu') as cicho_tam_correct \gset
select (:'cicho_tam_correct'::jsonb ->> 'correct_count')::integer = 1
  and (:'cicho_tam_correct'::jsonb ->> 'target_text') = 'Królowa Śniegu'
  as cicho_tam_correct_answer_advances_target \gset
\if :cicho_tam_correct_answer_advances_target
\else
  \echo 'FAIL: Cicho tam correct answer did not advance target'
  \quit 1
\endif
select count(*) = 0 as cicho_tam_target_not_leaked_to_public_events
from public.game_events
where room_id=:'room_id'::uuid
  and event_type in ('cicho_tam_round_prepared','cicho_tam_correct','cicho_tam_round_completed')
  and public_payload ? 'target_text' \gset
\if :cicho_tam_target_not_leaked_to_public_events
\else
  \echo 'FAIL: Cicho tam target leaked into public events'
  \quit 1
\endif

-- The persisted generic engine is tested with a synthetic definition only.
select public.create_competition_run(
  :'room_id'::uuid,
  'test-only',
  array[:'player_one_id'::uuid, :'player_two_id'::uuid],
  60000,
  'main'
) as created_run \gset
select (:'created_run'::jsonb ->> 'run_id') as competition_run_id \gset

select public.transition_competition_run(
  :'competition_run_id'::uuid, 'start', 0, null
) as run_started \gset
select (:'run_started'::jsonb ->> 'revision')::integer as run_revision \gset

select public.transition_competition_run(
  :'competition_run_id'::uuid, 'advance_turn', :run_revision, null
) as turn_advanced \gset
select (:'turn_advanced'::jsonb ->> 'revision')::integer as run_revision \gset

select (:'turn_advanced'::jsonb ->> 'active_turn_index')::integer = 1
  as persisted_turn_advanced \gset
\if :persisted_turn_advanced
\else
  \echo 'FAIL: competition run did not advance to the next player'
  \quit 1
\endif

-- Removing the player whose turn is active must keep the remaining turn order valid.
select public.remove_room_player(
  :'room_id'::uuid, :'player_two_id'::uuid, 'Usunięty w trakcie konkurencji'
);

select (
  select status = 'aborted'
    and describer_player_id = :'player_one_id'::uuid
    and guesser_player_id is null
    and guesser_nickname = 'Olek'
  from public.merlin_turns
  where id = :'departure_merlin_turn_id'::uuid
) as active_merlin_turn_aborted_after_player_departure \gset
\if :active_merlin_turn_aborted_after_player_departure
\else
  \echo 'FAIL: active Merlin turn was not safely aborted when its participant left'
  \quit 1
\endif

select (
  select cardinality(turn_order) = 1
    and turn_order[1] = :'player_one_id'::uuid
    and active_turn_index = 0
    and revision = 3
  from public.competition_runs
  where id = :'competition_run_id'::uuid
) as turn_order_repaired_after_removal \gset
\if :turn_order_repaired_after_removal
\else
  \echo 'FAIL: removing the active player did not repair the active turn order'
  \quit 1
\endif

select revision as run_revision
from public.competition_runs
where id = :'competition_run_id'::uuid \gset

select public.transition_competition_run(
  :'competition_run_id'::uuid, 'pause', :run_revision, null
) as run_paused \gset
select (:'run_paused'::jsonb ->> 'revision')::integer as run_revision \gset

select public.transition_competition_run(
  :'competition_run_id'::uuid, 'resume', :run_revision, null
) as run_resumed \gset
select (:'run_resumed'::jsonb ->> 'revision')::integer as run_revision \gset

select public.transition_competition_run(
  :'competition_run_id'::uuid, 'complete', :run_revision, null
) as run_completed \gset

select (
  select status = 'completed' and revision = 6
    and active_turn_index = 0 and round_number = 1
  from public.competition_runs
  where id = :'competition_run_id'::uuid
) as competition_run_persisted \gset
\if :competition_run_persisted
\else
  \echo 'FAIL: persisted competition run state/revision did not match transitions'
  \quit 1
\endif

select count(*) = 7 as competition_run_events_recorded
from public.game_events
where run_id = :'competition_run_id'::uuid \gset
\if :competition_run_events_recorded
\else
  \echo 'FAIL: competition run creation/transitions were not event-journaled'
  \quit 1
\endif


-- A separate TV device exchanges the one-time studio key for a read-only role.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000004', true);
select (public.authorize_studio(:'room_id'::uuid, :'studio_key')->>'ok')::boolean
  as studio_authorized \gset
\if :studio_authorized
\else
  \echo 'FAIL: valid Studio TV key was rejected'
  \quit 1
\endif

select count(*) = 1 as studio_can_read_roster
from public.room_players
where room_id = :'room_id'::uuid \gset
\if :studio_can_read_roster
\else
  \echo 'FAIL: Studio TV cannot read the public roster'
  \quit 1
\endif

select count(*) = 2 as studio_can_read_scoreboard
from public.game_scores
where room_id = :'room_id'::uuid \gset

select count(*) = 1 as studio_can_read_competition_run
from public.competition_runs
where id = :'competition_run_id'::uuid \gset

select count(*) = 2 as studio_can_read_public_merlin_turns
from public.merlin_turns
where room_id = :'room_id'::uuid \gset
\if :studio_can_read_public_merlin_turns
\else
  \echo 'FAIL: Studio TV cannot read public Merlin turn state'
  \quit 1
\endif
\if :studio_can_read_competition_run
\else
  \echo 'FAIL: Studio TV cannot read the public competition run state'
  \quit 1
\endif
\if :studio_can_read_scoreboard
\else
  \echo 'FAIL: Studio TV cannot read the public scoreboard'
  \quit 1
\endif

select count(*) = 0 as studio_cannot_read_private_state
from public.private_player_state \gset
\if :studio_cannot_read_private_state
\else
  \echo 'FAIL: Studio TV can read private player state'
  \quit 1
\endif

-- Authenticated users cannot bypass RPCs to read private room records or write tables.
select not has_table_privilege(current_user, 'public.rooms', 'SELECT')
  as room_records_are_private \gset
\if :room_records_are_private
\else
  \echo 'FAIL: authenticated role has direct access to private room records'
  \quit 1
\endif

select not has_table_privilege(current_user, 'public.room_players', 'INSERT')
  as roster_writes_require_rpc \gset
select not has_table_privilege(current_user, 'public.merlin_turns', 'INSERT')
  as merlin_turn_writes_require_rpc \gset
\if :merlin_turn_writes_require_rpc
\else
  \echo 'FAIL: authenticated role can create Merlin turns through direct table writes'
  \quit 1
\endif
\if :roster_writes_require_rpc
\else
  \echo 'FAIL: authenticated role can write directly to the player roster'
  \quit 1
\endif

-- Removing the player who received cards must not free those cards for reuse in the same cycle.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.remove_room_player(
  :'room_id'::uuid, :'player_one_id'::uuid, 'Test zachowania historii kart'
);
select count(*) = 4
  and count(*) filter (where recipient_player_id is null) = 4
  as merlin_history_survives_recipient_departure
from public.merlin_room_card_draws
where room_id = :'room_id'::uuid \gset
\if :merlin_history_survives_recipient_departure
\else
  \echo 'FAIL: player departure removed Merlin card no-repeat history'
  \quit 1
\endif

select count(*) = 4
  and count(*) filter (where assigned_player_id is null) = 4
  as ai_card_history_survives_recipient_departure
from public.merlin_ai_cards
where room_id = :'room_id'::uuid \gset
\if :ai_card_history_survives_recipient_departure
\else
  \echo 'FAIL: player departure removed AI no-repeat card history'
  \quit 1
\endif

select count(*) = 9 as ai_card_names_and_aliases_survive_departure
from public.merlin_ai_card_names
where room_id = :'room_id'::uuid \gset
\if :ai_card_names_and_aliases_survive_departure
\else
  \echo 'FAIL: primary name/aliases were removed after the recipient left'
  \quit 1
\endif

-- Bomba is the final competition: the losing team's expired clock finishes the whole room.
reset role;
update public.bomba_rounds
set active_turn_started_at=clock_timestamp()-interval '10 minutes'
where id=:'bomba_round_id'::uuid;
select public.expire_bomba_round(
  :'bomba_round_id'::uuid,
  (public.get_active_bomba_round(:'room_id'::uuid)->>'revision')::integer
) as bomba_expired \gset
select (:'bomba_expired'::jsonb ->> 'status')='completed'
  and (select status from public.rooms where id=:'room_id'::uuid)='finished'
  and (select status from public.room_public_state where room_id=:'room_id'::uuid)='finished'
  as bomba_finishes_entire_show \gset
\if :bomba_finishes_entire_show
\else
  \echo 'FAIL: Bomba expiry did not finish the whole show and public room state'
  \quit 1
\endif

rollback;

\echo 'PASS: room lifecycle, reconnect, role separation, Bomba finale and private player RLS'
