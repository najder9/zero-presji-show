-- Merlin, Monro round/turn lifecycle.
-- Timer and card adjudication are server-authoritative. Provisional scoring remains explicitly unverified.

create table public.merlin_turns (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  describer_player_id uuid references public.room_players(id) on delete set null,
  describer_nickname varchar(20) not null,
  guesser_player_id uuid references public.room_players(id) on delete set null,
  guesser_nickname varchar(20) not null,
  status text not null default 'ready'
    check (status in ('ready', 'running', 'paused', 'completed', 'aborted')),
  timer_duration_ms integer not null default 60000
    check (timer_duration_ms between 10000 and 300000),
  timer_remaining_ms integer not null default 60000
    check (timer_remaining_ms between 0 and 300000),
  timer_started_at timestamptz,
  current_card_id uuid,
  revision integer not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    describer_player_id is null or guesser_player_id is null
    or describer_player_id <> guesser_player_id
  ),
  check (
    status not in ('ready', 'running', 'paused')
    or (describer_player_id is not null and guesser_player_id is not null)
  ),
  check (
    (status = 'running' and timer_started_at is not null)
    or (status <> 'running' and timer_started_at is null)
  )
);

create index merlin_turns_room_created
  on public.merlin_turns (room_id, created_at desc);

create unique index merlin_turns_one_active_per_room
  on public.merlin_turns (room_id)
  where status in ('ready', 'running', 'paused');

alter table public.merlin_ai_cards
  add column turn_id uuid references public.merlin_turns(id) on delete set null,
  add column resolved_at timestamptz,
  add column resolution varchar(16)
    check (resolution in ('correct', 'foul', 'skip')),
  add column score_delta smallint
    check (score_delta in (-1, 1)),
  add column resolution_event_id bigint references public.game_events(id) on delete set null;

alter table public.merlin_turns
  add constraint merlin_turns_current_card_fk
  foreign key (current_card_id)
  references public.merlin_ai_cards(id)
  on delete set null;

alter table public.merlin_ai_cards
  add constraint merlin_ai_cards_resolution_snapshot_check
  check (
    (resolved_at is null and resolution is null and score_delta is null and resolution_event_id is null)
    or
    (resolved_at is not null and resolution is not null and score_delta is not null and resolution_event_id is not null)
  );

create index merlin_ai_cards_turn
  on public.merlin_ai_cards (turn_id, created_at desc)
  where turn_id is not null;

alter table public.game_scores
  drop constraint if exists game_scores_score_check;

alter table public.game_scores
  add constraint game_scores_score_range_check
  check (score between -999999 and 999999);

alter table public.merlin_turns enable row level security;

create policy "Room members can read Merlin turns"
  on public.merlin_turns for select
  to authenticated
  using (public.is_room_member(room_id));

revoke all on public.merlin_turns from public, anon, authenticated;
grant select on public.merlin_turns to authenticated;

create or replace function public.create_merlin_turn(
  p_room_id uuid,
  p_team_id uuid,
  p_describer_player_id uuid,
  p_guesser_player_id uuid,
  p_timer_duration_ms integer default 60000
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_room_status text;
  v_describer record;
  v_guesser record;
  v_turn public.merlin_turns%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;
  select status into v_room_status
  from public.rooms
  where id = p_room_id
  for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;
  if v_room_status <> 'in_progress' then
    raise exception 'ROOM_NOT_RUNNING';
  end if;
  if p_timer_duration_ms is null or p_timer_duration_ms not between 10000 and 300000 then
    raise exception 'INVALID_MERLIN_TIMER';
  end if;

  select p.id, p.nickname, p.team_id
  into v_describer
  from public.room_players p
  where p.id = p_describer_player_id
    and p.room_id = p_room_id
  for update;
  if not found then
    raise exception 'DESCRIBER_NOT_IN_ROOM';
  end if;

  select p.id, p.nickname, p.team_id
  into v_guesser
  from public.room_players p
  where p.id = p_guesser_player_id
    and p.room_id = p_room_id
  for update;
  if not found then
    raise exception 'GUESSER_NOT_IN_ROOM';
  end if;

  if p_describer_player_id = p_guesser_player_id then
    raise exception 'MERLIN_PLAYERS_MUST_DIFFER';
  end if;
  if v_describer.team_id is null or v_guesser.team_id is null
    or v_describer.team_id <> p_team_id
    or v_guesser.team_id <> p_team_id then
    raise exception 'MERLIN_PLAYERS_MUST_SHARE_TEAM';
  end if;

  insert into public.merlin_turns (
    room_id, team_id, describer_player_id, describer_nickname,
    guesser_player_id, guesser_nickname,
    status, timer_duration_ms, timer_remaining_ms, created_by
  )
  values (
    p_room_id, p_team_id, p_describer_player_id, v_describer.nickname,
    p_guesser_player_id, v_guesser.nickname,
    'ready', p_timer_duration_ms, p_timer_duration_ms, v_user_id
  )
  returning * into v_turn;

  insert into public.game_events (room_id, event_type, public_payload)
  values (
    p_room_id,
    'merlin_turn_created',
    jsonb_build_object(
      'turn_id', v_turn.id,
      'team_id', p_team_id,
      'describer_player_id', p_describer_player_id,
      'describer_nickname', v_describer.nickname,
      'guesser_player_id', p_guesser_player_id,
      'guesser_nickname', v_guesser.nickname,
      'timer_duration_ms', p_timer_duration_ms
    )
  );

  return jsonb_build_object(
    'ok', true,
    'turn_id', v_turn.id,
    'status', v_turn.status,
    'revision', v_turn.revision,
    'timer_duration_ms', v_turn.timer_duration_ms
  );
exception
  when unique_violation then
    raise exception 'MERLIN_TURN_ALREADY_ACTIVE';
end;
$$;

create or replace function public.transition_merlin_turn(
  p_turn_id uuid,
  p_action text,
  p_expected_revision integer,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_turn public.merlin_turns%rowtype;
  v_now timestamptz;
  v_remaining integer;
  v_event_type text;
  v_event_payload jsonb;
begin
  select * into v_turn
  from public.merlin_turns
  where id = p_turn_id
  for update;
  if not found then
    raise exception 'MERLIN_TURN_NOT_FOUND';
  end if;
  if not public.is_room_host(v_turn.room_id) then
    raise exception 'HOST_ONLY';
  end if;
  if p_expected_revision is null or p_expected_revision <> v_turn.revision then
    raise exception 'REVISION_CONFLICT';
  end if;

  v_now := clock_timestamp();
  v_remaining := v_turn.timer_remaining_ms;
  if v_turn.status = 'running' then
    v_remaining := greatest(
      0,
      v_turn.timer_remaining_ms
      - floor(extract(epoch from (v_now - v_turn.timer_started_at)) * 1000)::integer
    );
  end if;

  case p_action
    when 'start' then
      if v_turn.status <> 'ready' then raise exception 'INVALID_MERLIN_TURN_TRANSITION'; end if;
      v_turn.status := 'running';
      v_turn.timer_remaining_ms := v_turn.timer_duration_ms;
      v_turn.timer_started_at := v_now;
      v_event_type := 'merlin_turn_started';

    when 'pause' then
      if v_turn.status <> 'running' then raise exception 'INVALID_MERLIN_TURN_TRANSITION'; end if;
      if v_remaining <= 0 then raise exception 'TIMER_EXPIRED'; end if;
      v_turn.status := 'paused';
      v_turn.timer_remaining_ms := v_remaining;
      v_turn.timer_started_at := null;
      v_event_type := 'merlin_turn_paused';

    when 'resume' then
      if v_turn.status <> 'paused' then raise exception 'INVALID_MERLIN_TURN_TRANSITION'; end if;
      if v_turn.timer_remaining_ms <= 0 then raise exception 'TIMER_EXPIRED'; end if;
      v_turn.status := 'running';
      v_turn.timer_started_at := v_now;
      v_event_type := 'merlin_turn_resumed';

    when 'complete' then
      if v_turn.status not in ('ready', 'running', 'paused') then
        raise exception 'INVALID_MERLIN_TURN_TRANSITION';
      end if;
      v_turn.status := 'completed';
      v_turn.timer_remaining_ms := v_remaining;
      v_turn.timer_started_at := null;
      v_event_type := 'merlin_turn_completed';

    when 'abort' then
      if v_turn.status not in ('ready', 'running', 'paused') then
        raise exception 'INVALID_MERLIN_TURN_TRANSITION';
      end if;
      if char_length(btrim(coalesce(p_reason, ''))) not between 1 and 160 then
        raise exception 'INVALID_MERLIN_ABORT_REASON';
      end if;
      v_turn.status := 'aborted';
      v_turn.timer_remaining_ms := v_remaining;
      v_turn.timer_started_at := null;
      v_event_type := 'merlin_turn_aborted';

    else
      raise exception 'INVALID_MERLIN_TURN_ACTION';
  end case;

  v_turn.revision := v_turn.revision + 1;
  v_turn.updated_at := v_now;
  v_event_payload := jsonb_build_object(
    'turn_id', v_turn.id,
    'status', v_turn.status,
    'revision', v_turn.revision,
    'timer_remaining_ms', v_turn.timer_remaining_ms
  );
  if p_action = 'abort' then
    v_event_payload := v_event_payload || jsonb_build_object('reason', btrim(p_reason));
  end if;

  update public.merlin_turns
  set status = v_turn.status,
      timer_remaining_ms = v_turn.timer_remaining_ms,
      timer_started_at = v_turn.timer_started_at,
      revision = v_turn.revision,
      updated_at = v_turn.updated_at
  where id = v_turn.id;

  insert into public.game_events (room_id, event_type, public_payload)
  values (v_turn.room_id, v_event_type, v_event_payload);

  return jsonb_build_object(
    'ok', true,
    'turn_id', v_turn.id,
    'status', v_turn.status,
    'revision', v_turn.revision,
    'timer_remaining_ms', v_turn.timer_remaining_ms,
    'timer_started_at', v_turn.timer_started_at
  );
end;
$$;

create or replace function public.begin_merlin_ai_turn_generation(
  p_room_id uuid,
  p_turn_id uuid,
  p_player_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_turn public.merlin_turns%rowtype;
  v_now timestamptz;
  v_context jsonb;
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  perform 1 from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_turn
  from public.merlin_turns
  where id = p_turn_id and room_id = p_room_id
  for update;
  if not found then raise exception 'MERLIN_TURN_NOT_FOUND'; end if;
  if v_turn.status not in ('ready', 'running') then
    raise exception 'MERLIN_TURN_NOT_ACTIVE';
  end if;
  if v_turn.describer_player_id <> p_player_id then
    raise exception 'MERLIN_PLAYER_IS_NOT_DESCRIBER';
  end if;
  if v_turn.current_card_id is not null then
    raise exception 'MERLIN_CARD_ALREADY_ACTIVE';
  end if;

  v_now := clock_timestamp();
  if v_turn.status = 'running' and greatest(
    0,
    v_turn.timer_remaining_ms
      - floor(extract(epoch from (v_now - v_turn.timer_started_at)) * 1000)::integer
  ) <= 0 then
    raise exception 'TIMER_EXPIRED';
  end if;

  v_context := public.begin_merlin_ai_generation(p_room_id);
  return v_context || jsonb_build_object('turn_id', v_turn.id);
end;
$$;

create or replace function public.save_merlin_ai_turn_card(
  p_room_id uuid,
  p_turn_id uuid,
  p_player_id uuid,
  p_character_name text,
  p_category text,
  p_aliases text[],
  p_forbidden_words text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_turn public.merlin_turns%rowtype;
  v_now timestamptz;
  v_card jsonb;
  v_card_id uuid;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  perform 1 from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_turn
  from public.merlin_turns
  where id = p_turn_id and room_id = p_room_id
  for update;
  if not found then raise exception 'MERLIN_TURN_NOT_FOUND'; end if;
  if v_turn.status not in ('ready', 'running') then
    raise exception 'MERLIN_TURN_NOT_ACTIVE';
  end if;
  if v_turn.describer_player_id <> p_player_id then
    raise exception 'MERLIN_PLAYER_IS_NOT_DESCRIBER';
  end if;
  if v_turn.current_card_id is not null then
    raise exception 'MERLIN_CARD_ALREADY_ACTIVE';
  end if;

  v_now := clock_timestamp();
  if v_turn.status = 'running' and greatest(
    0,
    v_turn.timer_remaining_ms
      - floor(extract(epoch from (v_now - v_turn.timer_started_at)) * 1000)::integer
  ) <= 0 then
    raise exception 'TIMER_EXPIRED';
  end if;

  v_card := public.save_merlin_ai_generated_card(
    p_room_id, p_player_id, p_character_name, p_category, p_aliases, p_forbidden_words
  );
  v_card_id := (v_card ->> 'card_id')::uuid;

  update public.merlin_ai_cards
  set turn_id = p_turn_id
  where id = v_card_id and room_id = p_room_id;

  update public.merlin_turns
  set current_card_id = v_card_id,
      revision = revision + 1,
      updated_at = v_now
  where id = p_turn_id;

  return v_card || jsonb_build_object(
    'turn_id', p_turn_id,
    'turn_revision', v_turn.revision + 1
  );
end;
$$;

create or replace function public.resolve_merlin_current_card(
  p_turn_id uuid,
  p_expected_revision integer,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_turn public.merlin_turns%rowtype;
  v_card public.merlin_ai_cards%rowtype;
  v_now timestamptz;
  v_remaining integer;
  v_delta integer;
  v_score integer;
  v_score_event_id bigint;
  v_resolution text;
begin
  select * into v_turn
  from public.merlin_turns
  where id = p_turn_id
  for update;
  if not found then raise exception 'MERLIN_TURN_NOT_FOUND'; end if;
  if not public.is_room_host(v_turn.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision <> v_turn.revision then
    raise exception 'REVISION_CONFLICT';
  end if;
  if v_turn.status <> 'running' then raise exception 'MERLIN_TURN_NOT_RUNNING'; end if;
  if v_turn.current_card_id is null then raise exception 'MERLIN_NO_ACTIVE_CARD'; end if;

  v_now := clock_timestamp();
  v_remaining := greatest(
    0,
    v_turn.timer_remaining_ms
      - floor(extract(epoch from (v_now - v_turn.timer_started_at)) * 1000)::integer
  );
  if v_remaining <= 0 then raise exception 'TIMER_EXPIRED'; end if;

  select * into v_card
  from public.merlin_ai_cards
  where id = v_turn.current_card_id
    and turn_id = v_turn.id
    and room_id = v_turn.room_id
  for update;
  if not found then raise exception 'MERLIN_CARD_NOT_FOUND'; end if;
  if v_card.resolved_at is not null then raise exception 'MERLIN_CARD_ALREADY_RESOLVED'; end if;

  case p_outcome
    when 'correct' then v_delta := 1; v_resolution := 'correct';
    when 'foul' then v_delta := -1; v_resolution := 'foul';
    when 'skip' then v_delta := -1; v_resolution := 'skip';
    else raise exception 'INVALID_MERLIN_OUTCOME';
  end case;

  update public.game_scores
  set score = score + v_delta, updated_at = v_now
  where room_id = v_turn.room_id
    and team_id = v_turn.team_id
    and score + v_delta between -999999 and 999999
  returning score into v_score;
  if not found then raise exception 'MERLIN_SCORE_LIMIT_EXCEEDED'; end if;

  insert into public.game_events (room_id, event_type, public_payload)
  values (
    v_turn.room_id,
    'score_adjusted',
    jsonb_build_object(
      'team_id', v_turn.team_id,
      'delta', v_delta,
      'reason', case v_resolution
        when 'correct' then 'Merlin, Monro — poprawna odpowiedź (punktacja robocza)'
        when 'foul' then 'Merlin, Monro — zakazane słowo (punktacja robocza)'
        else 'Merlin, Monro — pas (punktacja robocza)'
      end,
      'merlin_turn_id', v_turn.id,
      'merlin_card_id', v_card.id
    )
  )
  returning id into v_score_event_id;

  update public.merlin_ai_cards
  set resolved_at = v_now,
      resolution = v_resolution,
      score_delta = v_delta,
      resolution_event_id = v_score_event_id
  where id = v_card.id;

  update public.merlin_turns
  set current_card_id = null,
      revision = revision + 1,
      updated_at = v_now
  where id = v_turn.id;

  insert into public.game_events (room_id, event_type, public_payload)
  values (
    v_turn.room_id,
    'merlin_card_resolved',
    jsonb_build_object(
      'turn_id', v_turn.id,
      'team_id', v_turn.team_id,
      'outcome', v_resolution,
      'delta', v_delta,
      'score', v_score,
      'revision', v_turn.revision + 1
    )
  );

  return jsonb_build_object(
    'ok', true,
    'turn_id', v_turn.id,
    'outcome', v_resolution,
    'delta', v_delta,
    'score', v_score,
    'revision', v_turn.revision + 1
  );
end;
$$;


-- Generic host corrections and reversals must remain usable when a game has taken a team below zero.
create or replace function public.adjust_team_score(
  p_room_id uuid,
  p_team_id uuid,
  p_delta integer,
  p_reason text,
  p_reverses_event_id bigint default null
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $adjust_score$
declare
  v_current_score integer;
  v_original_event public.game_events%rowtype;
  v_original_delta integer;
  v_event_id bigint;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if p_delta is null or p_delta = 0 or p_delta not between -1000 and 1000 then
    raise exception 'INVALID_SCORE_DELTA';
  end if;

  if char_length(v_reason) not between 1 and 160 then
    raise exception 'INVALID_SCORE_REASON';
  end if;

  perform 1 from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if not exists (
    select 1 from public.teams t
    where t.id = p_team_id and t.room_id = p_room_id
  ) then
    raise exception 'TEAM_NOT_IN_ROOM';
  end if;

  if p_reverses_event_id is not null then
    select * into v_original_event
    from public.game_events e
    where e.id = p_reverses_event_id
      and e.room_id = p_room_id
      and e.event_type = 'score_adjusted';

    if not found then
      raise exception 'SCORE_EVENT_NOT_FOUND';
    end if;

    if (v_original_event.public_payload ->> 'team_id')::uuid <> p_team_id then
      raise exception 'SCORE_EVENT_TEAM_MISMATCH';
    end if;

    if exists (
      select 1 from public.game_events e
      where e.room_id = p_room_id
        and e.event_type = 'score_adjusted'
        and e.public_payload ->> 'reverses_event_id' = p_reverses_event_id::text
    ) then
      raise exception 'SCORE_EVENT_ALREADY_REVERSED';
    end if;

    v_original_delta := (v_original_event.public_payload ->> 'delta')::integer;
    if p_delta <> -v_original_delta then
      raise exception 'INVALID_REVERSAL_DELTA';
    end if;
  end if;

  select score into v_current_score
  from public.game_scores
  where room_id = p_room_id and team_id = p_team_id
  for update;

  if not found then
    raise exception 'SCORE_ROW_NOT_FOUND';
  end if;

  if v_current_score + p_delta < -999999
    or v_current_score + p_delta > 999999 then
    raise exception 'SCORE_LIMIT_EXCEEDED';
  end if;

  update public.game_scores
  set score = score + p_delta, updated_at = now()
  where room_id = p_room_id and team_id = p_team_id;

  insert into public.game_events (room_id, event_type, public_payload)
  values (
    p_room_id,
    'score_adjusted',
    jsonb_build_object(
      'team_id', p_team_id,
      'delta', p_delta,
      'reason', v_reason,
      'reverses_event_id', p_reverses_event_id
    )
  )
  returning id into v_event_id;

  return v_event_id;
end;
$adjust_score$;

revoke all on function public.create_merlin_turn(uuid, uuid, uuid, uuid, integer)
  from public, anon;
revoke all on function public.transition_merlin_turn(uuid, text, integer, text)
  from public, anon;
revoke all on function public.begin_merlin_ai_turn_generation(uuid, uuid, uuid)
  from public, anon;
revoke all on function public.save_merlin_ai_turn_card(uuid, uuid, uuid, text, text, text[], text[])
  from public, anon;
revoke all on function public.resolve_merlin_current_card(uuid, integer, text)
  from public, anon;

grant execute on function public.create_merlin_turn(uuid, uuid, uuid, uuid, integer)
  to authenticated;
grant execute on function public.transition_merlin_turn(uuid, text, integer, text)
  to authenticated;
grant execute on function public.begin_merlin_ai_turn_generation(uuid, uuid, uuid)
  to authenticated;
grant execute on function public.save_merlin_ai_turn_card(uuid, uuid, uuid, text, text, text[], text[])
  to authenticated;
grant execute on function public.resolve_merlin_current_card(uuid, integer, text)
  to authenticated;



-- The host can inspect ordinary private assignments, but must not be able to read a Merlin answer/taboo card.
create or replace function public.can_read_private_player_state(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $private_read$
  select exists (
    select 1
    from public.room_players p
    where p.id = p_player_id
      and (
        exists (
          select 1
          from public.room_memberships m
          where m.player_id = p.id
            and m.user_id = auth.uid()
            and m.role = 'player'
        )
        or (
          public.is_room_host(p.room_id)
          and not exists (
            select 1
            from public.private_player_state s
            where s.player_id = p.id
              and s.private_kind = 'merlin-monro-card'
          )
        )
      )
  );
$private_read$;

-- If a participant leaves or is removed mid-turn, abort the turn atomically but keep its history.
create or replace function public.abort_merlin_turn_on_player_departure()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $abort_turn$
declare
  v_turn public.merlin_turns%rowtype;
  v_now timestamptz;
  v_remaining integer;
begin
  for v_turn in
    select *
    from public.merlin_turns t
    where t.room_id = old.room_id
      and t.status in ('ready', 'running', 'paused')
      and (
        t.describer_player_id = old.id
        or t.guesser_player_id = old.id
      )
    for update
  loop
    v_now := clock_timestamp();
    v_remaining := v_turn.timer_remaining_ms;
    if v_turn.status = 'running' then
      v_remaining := greatest(
        0,
        v_turn.timer_remaining_ms
          - floor(extract(epoch from (v_now - v_turn.timer_started_at)) * 1000)::integer
      );
    end if;

    update public.merlin_turns
    set status = 'aborted',
        timer_remaining_ms = v_remaining,
        timer_started_at = null,
        describer_player_id = case when describer_player_id = old.id then null else describer_player_id end,
        guesser_player_id = case when guesser_player_id = old.id then null else guesser_player_id end,
        revision = revision + 1,
        updated_at = v_now
    where id = v_turn.id;

    insert into public.game_events (room_id, event_type, public_payload)
    values (
      old.room_id,
      'merlin_turn_aborted',
      jsonb_build_object(
        'turn_id', v_turn.id,
        'reason', 'Uczestnik opuścił pokój.',
        'departed_nickname', old.nickname,
        'revision', v_turn.revision + 1
      )
    );
  end loop;

  return old;
end;
$abort_turn$;

revoke all on function public.abort_merlin_turn_on_player_departure()
  from public, anon, authenticated;

create trigger room_player_aborts_active_merlin_turn
  before delete on public.room_players
  for each row
  execute function public.abort_merlin_turn_on_player_departure();

alter table public.merlin_turns replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.merlin_turns;
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;
