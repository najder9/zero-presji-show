-- Pair both participants in one team and exercise the complete server-authoritative Merlin turn.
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

select (:'created_merlin_turn'::jsonb ->> 'status') = 'ready'
  and (:'created_merlin_turn'::jsonb ->> 'revision')::integer = 0
  as merlin_turn_initial_state \gset
\if :merlin_turn_initial_state
\else
  \echo 'FAIL: Merlin turn was not created in ready state'
  \quit 1
\endif

-- Only one live turn can exist in the room at a time.
select set_config('test.room_id', :'room_id', true);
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

select public.transition_merlin_turn(:'merlin_turn_id'::uuid, 'start', 0) as merlin_started \gset
select (:'merlin_started'::jsonb ->> 'revision')::integer as merlin_revision \gset
select public.transition_merlin_turn(:'merlin_turn_id'::uuid, 'pause', :merlin_revision) as merlin_paused \gset
select (:'merlin_paused'::jsonb ->> 'revision')::integer as merlin_revision \gset
select public.transition_merlin_turn(:'merlin_turn_id'::uuid, 'resume', :merlin_revision) as merlin_resumed \gset
select (:'merlin_resumed'::jsonb ->> 'revision')::integer as merlin_revision \gset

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

select set_config('test.turn_id', :'merlin_turn_id', true);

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

select count(*) = 1
  and count(*) filter (where assigned_player_id is null) = 1
  as ai_card_history_survives_recipient_departure
from public.merlin_ai_cards
where room_id = :'room_id'::uuid \gset
\if :ai_card_history_survives_recipient_departure
\else
  \echo 'FAIL: player departure removed AI no-repeat card history'
  \quit 1
\endif

select count(*) = 3 as ai_card_names_and_aliases_survive_departure
from public.merlin_ai_card_names
where room_id = :'room_id'::uuid \gset
\if :ai_card_names_and_aliases_survive_departure
\else
  \echo 'FAIL: primary name/aliases were removed after the recipient left'
  \quit 1
\endif

reset role;
rollback;

\echo 'PASS: room lifecycle, reconnect, role separation and private player RLS'
