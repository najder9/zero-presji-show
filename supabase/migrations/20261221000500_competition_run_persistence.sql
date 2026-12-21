-- Persisted, server-authoritative competition runs.
-- Only verified competition definitions registered by a reviewed migration can be launched.
-- No real competition definition is seeded by this migration.

create table public.competition_definitions (
  key varchar(48) primary key,
  title varchar(96) not null,
  rules_version varchar(32) not null,
  implementation_key varchar(80) not null,
  verification_reference text not null,
  verified_at timestamptz not null,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  check (char_length(btrim(key)) > 0),
  check (char_length(btrim(rules_version)) > 0),
  check (char_length(btrim(implementation_key)) > 0),
  check (char_length(btrim(verification_reference)) > 0)
);

alter table public.competition_definitions enable row level security;
revoke all on public.competition_definitions from public, anon, authenticated;

create table public.competition_runs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  competition_key varchar(48) not null references public.competition_definitions(key),
  rules_version varchar(32) not null,
  implementation_key varchar(80) not null,
  status text not null default 'ready'
    check (status in ('ready', 'running', 'paused', 'completed', 'aborted')),
  phase_key varchar(48) not null default 'main',
  phase_label varchar(96) not null,
  round_number integer not null default 1 check (round_number > 0),
  turn_order uuid[] not null default array[]::uuid[],
  active_turn_index integer,
  timer_duration_ms integer,
  timer_remaining_ms integer,
  timer_started_at timestamptz,
  revision integer not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (cardinality(turn_order) = 0 and active_turn_index is null)
    or (
      cardinality(turn_order) > 0
      and active_turn_index >= 0
      and active_turn_index < cardinality(turn_order)
    )
  ),
  check (timer_duration_ms is null or timer_duration_ms between 1 and 86400000),
  check (timer_remaining_ms is null or timer_remaining_ms between 0 and 86400000),
  check (
    (timer_duration_ms is null and timer_remaining_ms is null and timer_started_at is null)
    or (
      timer_duration_ms is not null
      and timer_remaining_ms is not null
      and (
        (status = 'running' and timer_started_at is not null)
        or (status <> 'running' and timer_started_at is null)
      )
    )
  )
);

create index competition_runs_room_created
  on public.competition_runs (room_id, created_at desc);

create index competition_runs_room_status
  on public.competition_runs (room_id, status);

alter table public.competition_runs enable row level security;

create policy "Room members can read competition runs"
  on public.competition_runs for select
  to authenticated
  using (public.is_room_member(room_id));

revoke all on public.competition_runs from anon, authenticated;
grant select on public.competition_runs to authenticated;

alter table public.game_events
  add column run_id uuid references public.competition_runs(id) on delete set null;

create index game_events_run_order
  on public.game_events (run_id, id)
  where run_id is not null;

create or replace function public.create_competition_run(
  p_room_id uuid,
  p_competition_key text,
  p_turn_order uuid[] default array[]::uuid[],
  p_timer_duration_ms integer default null,
  p_phase_key text default 'main'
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
  v_definition public.competition_definitions%rowtype;
  v_run_id uuid;
  v_turn_order uuid[] := coalesce(p_turn_order, array[]::uuid[]);
  v_phase_key text := btrim(coalesce(p_phase_key, 'main'));
  v_event_id bigint;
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

  select * into v_definition
  from public.competition_definitions d
  where d.key = p_competition_key
    and d.enabled = true
    and d.verified_at is not null;

  if not found then
    raise exception 'COMPETITION_NOT_VERIFIED_OR_ENABLED';
  end if;

  if char_length(v_phase_key) not between 1 and 48 then
    raise exception 'INVALID_PHASE_KEY';
  end if;

  if p_timer_duration_ms is not null
    and p_timer_duration_ms not between 1 and 86400000 then
    raise exception 'INVALID_TIMER_DURATION';
  end if;

  if cardinality(v_turn_order) > 32 then
    raise exception 'TURN_ORDER_TOO_LARGE';
  end if;

  if cardinality(v_turn_order) <> (
    select count(distinct turn_id)
    from unnest(v_turn_order) as ordered_players(turn_id)
  ) then
    raise exception 'DUPLICATE_PLAYER_IN_TURN_ORDER';
  end if;

  if exists (
    select 1
    from unnest(v_turn_order) as ordered_players(turn_id)
    where not exists (
      select 1 from public.room_players p
      where p.id = ordered_players.turn_id
        and p.room_id = p_room_id
    )
  ) then
    raise exception 'PLAYER_NOT_IN_ROOM';
  end if;

  if exists (
    select 1 from public.competition_runs r
    where r.room_id = p_room_id
      and r.status in ('ready', 'running', 'paused')
  ) then
    raise exception 'ANOTHER_COMPETITION_RUN_IS_ACTIVE';
  end if;

  insert into public.competition_runs (
    room_id, competition_key, rules_version, implementation_key,
    status, phase_key, phase_label, round_number,
    turn_order, active_turn_index, timer_duration_ms,
    timer_remaining_ms, timer_started_at, revision, created_by
  )
  values (
    p_room_id, v_definition.key, v_definition.rules_version,
    v_definition.implementation_key, 'ready', v_phase_key,
    v_definition.title, 1, v_turn_order,
    case when cardinality(v_turn_order) > 0 then 0 else null end,
    p_timer_duration_ms, p_timer_duration_ms, null, 0, v_user_id
  )
  returning id into v_run_id;

  insert into public.game_events (room_id, run_id, event_type, public_payload)
  values (
    p_room_id,
    v_run_id,
    'competition_run_created',
    jsonb_build_object(
      'competition_key', v_definition.key,
      'rules_version', v_definition.rules_version,
      'implementation_key', v_definition.implementation_key,
      'phase_key', v_phase_key,
      'turn_count', cardinality(v_turn_order),
      'timer_duration_ms', p_timer_duration_ms
    )
  )
  returning id into v_event_id;

  return jsonb_build_object(
    'ok', true,
    'run_id', v_run_id,
    'status', 'ready',
    'revision', 0,
    'event_id', v_event_id
  );
end;
$$;

create or replace function public.transition_competition_run(
  p_run_id uuid,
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
  v_run public.competition_runs%rowtype;
  v_now timestamptz;
  v_remaining integer;
  v_next_index integer;
  v_next_round integer;
  v_from_player uuid;
  v_to_player uuid;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_event_type text;
  v_event_payload jsonb;
  v_event_id bigint;
begin
  select * into v_run
  from public.competition_runs
  where id = p_run_id
  for update;

  if not found then
    raise exception 'COMPETITION_RUN_NOT_FOUND';
  end if;

  if not public.is_room_host(v_run.room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if p_expected_revision is null or p_expected_revision <> v_run.revision then
    raise exception 'REVISION_CONFLICT';
  end if;

  -- Start measuring time only after the row lock is acquired.
  v_now := clock_timestamp();
  v_remaining := v_run.timer_remaining_ms;

  if v_run.status = 'running' and v_run.timer_duration_ms is not null then
    v_remaining := greatest(
      0,
      coalesce(v_run.timer_remaining_ms, v_run.timer_duration_ms)
      - floor(extract(epoch from (v_now - v_run.timer_started_at)) * 1000)::integer
    );
  end if;

  case p_action
    when 'start' then
      if v_run.status <> 'ready' then
        raise exception 'INVALID_RUN_TRANSITION';
      end if;

      v_run.status := 'running';
      v_run.timer_remaining_ms := v_run.timer_duration_ms;
      v_run.timer_started_at := case
        when v_run.timer_duration_ms is null then null
        else v_now
      end;
      v_event_type := 'run_started';
      v_event_payload := jsonb_build_object(
        'timer_duration_ms', v_run.timer_duration_ms
      );

    when 'pause' then
      if v_run.status <> 'running' then
        raise exception 'INVALID_RUN_TRANSITION';
      end if;
      if v_run.timer_duration_ms is not null and v_remaining <= 0 then
        raise exception 'TIMER_EXPIRED';
      end if;

      v_run.status := 'paused';
      v_run.timer_remaining_ms := v_remaining;
      v_run.timer_started_at := null;
      v_event_type := 'run_paused';
      v_event_payload := jsonb_build_object(
        'timer_remaining_ms', v_run.timer_remaining_ms
      );

    when 'resume' then
      if v_run.status <> 'paused' then
        raise exception 'INVALID_RUN_TRANSITION';
      end if;
      if v_run.timer_duration_ms is not null
        and coalesce(v_run.timer_remaining_ms, 0) <= 0 then
        raise exception 'TIMER_EXPIRED';
      end if;

      v_run.status := 'running';
      v_run.timer_started_at := case
        when v_run.timer_duration_ms is null then null
        else v_now
      end;
      v_event_type := 'run_resumed';
      v_event_payload := jsonb_build_object(
        'timer_remaining_ms', v_run.timer_remaining_ms
      );

    when 'complete' then
      if v_run.status not in ('running', 'paused') then
        raise exception 'INVALID_RUN_TRANSITION';
      end if;

      v_run.status := 'completed';
      v_run.timer_remaining_ms := v_remaining;
      v_run.timer_started_at := null;
      v_event_type := 'run_completed';
      v_event_payload := jsonb_build_object(
        'timer_remaining_ms', v_run.timer_remaining_ms
      );

    when 'abort' then
      if v_run.status not in ('ready', 'running', 'paused') then
        raise exception 'INVALID_RUN_TRANSITION';
      end if;
      if char_length(v_reason) not between 1 and 160 then
        raise exception 'INVALID_ABORT_REASON';
      end if;

      v_run.status := 'aborted';
      v_run.timer_remaining_ms := v_remaining;
      v_run.timer_started_at := null;
      v_event_type := 'run_aborted';
      v_event_payload := jsonb_build_object(
        'reason', v_reason,
        'timer_remaining_ms', v_run.timer_remaining_ms
      );

    when 'advance_turn' then
      if v_run.status <> 'running' then
        raise exception 'INVALID_RUN_TRANSITION';
      end if;
      if cardinality(v_run.turn_order) < 2 or v_run.active_turn_index is null then
        raise exception 'TURN_ORDER_NOT_CONFIGURED';
      end if;
      if v_run.timer_duration_ms is not null and v_remaining <= 0 then
        raise exception 'TIMER_EXPIRED';
      end if;

      v_from_player := v_run.turn_order[v_run.active_turn_index + 1];
      v_next_index := (v_run.active_turn_index + 1) % cardinality(v_run.turn_order);
      v_to_player := v_run.turn_order[v_next_index + 1];
      v_next_round := case
        when v_next_index = 0 then v_run.round_number + 1
        else v_run.round_number
      end;

      if not exists (
        select 1 from public.room_players p
        where p.id = v_to_player and p.room_id = v_run.room_id
      ) then
        raise exception 'NEXT_TURN_PLAYER_NO_LONGER_IN_ROOM';
      end if;

      v_run.active_turn_index := v_next_index;
      v_run.round_number := v_next_round;
      v_event_type := 'turn_advanced';
      v_event_payload := jsonb_build_object(
        'from_player_id', v_from_player,
        'to_player_id', v_to_player,
        'round_number', v_next_round,
        'timer_remaining_ms', v_remaining
      );

    else
      raise exception 'UNKNOWN_RUN_ACTION';
  end case;

  v_run.revision := v_run.revision + 1;
  v_run.updated_at := v_now;

  update public.competition_runs
  set status = v_run.status,
      round_number = v_run.round_number,
      active_turn_index = v_run.active_turn_index,
      timer_remaining_ms = v_run.timer_remaining_ms,
      timer_started_at = v_run.timer_started_at,
      revision = v_run.revision,
      updated_at = v_run.updated_at
  where id = p_run_id;

  v_event_payload := coalesce(v_event_payload, '{}'::jsonb) || jsonb_build_object(
    'status', v_run.status,
    'revision', v_run.revision,
    'round_number', v_run.round_number,
    'phase_key', v_run.phase_key
  );

  insert into public.game_events (room_id, run_id, event_type, public_payload)
  values (v_run.room_id, v_run.id, v_event_type, v_event_payload)
  returning id into v_event_id;

  return jsonb_build_object(
    'ok', true,
    'run_id', v_run.id,
    'status', v_run.status,
    'revision', v_run.revision,
    'round_number', v_run.round_number,
    'active_turn_index', v_run.active_turn_index,
    'timer_remaining_ms', v_remaining,
    'event_id', v_event_id
  );
end;
$$;

revoke all on function public.create_competition_run(uuid, text, uuid[], integer, text)
  from public, anon;
revoke all on function public.transition_competition_run(uuid, text, integer, text)
  from public, anon;

grant execute on function public.create_competition_run(uuid, text, uuid[], integer, text)
  to authenticated;
grant execute on function public.transition_competition_run(uuid, text, integer, text)
  to authenticated;

alter table public.competition_runs replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.competition_runs;
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;
