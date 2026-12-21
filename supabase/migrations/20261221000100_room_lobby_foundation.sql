-- Zero Presji Show: secure lobby/session foundation.
-- Apply with the Supabase SQL editor or Supabase CLI migrations.
-- Public lobby rows are deliberately separated from PIN hashes and player secrets.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  pin_hash text not null unique,
  studio_key_hash text not null unique,
  host_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'lobby'
    check (status in ('lobby', 'in_progress', 'paused', 'finished')),
  max_players smallint not null default 8 check (max_players between 2 and 32),
  team_count smallint not null default 2 check (team_count between 2 and 4),
  host_mode text not null default 'human'
    check (host_mode in ('human', 'pan-presja')),
  host_persona text not null default 'showman'
    check (host_persona in ('showman', 'sarkasta', 'gentleman', 'bez-litosci')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '8 hours')
);

create table public.room_public_state (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  status text not null default 'lobby'
    check (status in ('lobby', 'in_progress', 'paused', 'finished')),
  max_players smallint not null default 8,
  team_count smallint not null default 2,
  host_mode text not null default 'human',
  host_persona text not null default 'showman',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  name varchar(32) not null,
  sort_order smallint not null,
  unique (room_id, id),
  unique (room_id, sort_order),
  unique (room_id, name)
);

create table public.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  nickname varchar(20) not null check (char_length(btrim(nickname)) between 2 and 20),
  team_id uuid,
  joined_at timestamptz not null default now(),
  constraint room_players_team_same_room
    foreign key (team_id, room_id)
    references public.teams(id, room_id)
    on delete restrict
);

create unique index room_players_nickname_per_room
  on public.room_players (room_id, lower(nickname));

create index room_players_room_joined
  on public.room_players (room_id, joined_at);

-- Auth identities are stored separately from the public roster.
-- This prevents user IDs and role membership from leaking through lobby queries.
create table public.room_memberships (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('host', 'player', 'studio')),
  player_id uuid references public.room_players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (room_id, user_id),
  unique (player_id),
  check (
    (role in ('host', 'studio') and player_id is null)
    or (role = 'player' and player_id is not null)
  )
);

create index room_memberships_user_room
  on public.room_memberships (user_id, room_id);

create table public.private_player_state (
  player_id uuid primary key references public.room_players(id) on delete cascade,
  private_kind varchar(48) not null,
  private_payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(private_payload) = 'object'),
  updated_at timestamptz not null default now()
);

-- Only public, non-sensitive event data belongs here.
-- Never put private roles, hidden words or unrevealed answers in public_payload.
create table public.game_events (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  actor_player_id uuid references public.room_players(id) on delete set null,
  event_type varchar(64) not null,
  public_payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(public_payload) = 'object'),
  created_at timestamptz not null default now()
);

create index game_events_room_order
  on public.game_events (room_id, id);

-- Per-auth-user throttling is an additional guard. A production deployment
-- must also apply IP/device-level rate limiting at the edge.
create table public.room_join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now(),
  successful boolean not null default false
);

create index room_join_attempts_user_time
  on public.room_join_attempts (user_id, attempted_at desc)
  where successful = false;

-- Security-definer helpers avoid recursive RLS policy lookups.
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.room_memberships m
    where m.room_id = p_room_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_room_host(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.room_memberships m
    where m.room_id = p_room_id
      and m.user_id = auth.uid()
      and m.role = 'host'
  );
$$;

create or replace function public.can_read_private_player_state(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.room_players p
    where p.id = p_player_id
      and (
        public.is_room_host(p.room_id)
        or exists (
          select 1
          from public.room_memberships m
          where m.player_id = p.id
            and m.user_id = auth.uid()
            and m.role = 'player'
        )
      )
  );
$$;

alter table public.rooms enable row level security;
alter table public.room_public_state enable row level security;
alter table public.teams enable row level security;
alter table public.room_players enable row level security;
alter table public.room_memberships enable row level security;
alter table public.private_player_state enable row level security;
alter table public.game_events enable row level security;
alter table public.room_join_attempts enable row level security;

create policy "Room members can read public room state"
  on public.room_public_state for select
  to authenticated
  using (public.is_room_member(room_id));

create policy "Room members can read teams"
  on public.teams for select
  to authenticated
  using (public.is_room_member(room_id));

create policy "Room members can read public player roster"
  on public.room_players for select
  to authenticated
  using (public.is_room_member(room_id));

create policy "Players and host can read authorized private state"
  on public.private_player_state for select
  to authenticated
  using (public.can_read_private_player_state(player_id));

create policy "Room members can read public event history"
  on public.game_events for select
  to authenticated
  using (public.is_room_member(room_id));

-- Clients may read only the safe public tables. All writes go through RPCs.
revoke all on public.rooms from anon, authenticated;
revoke all on public.room_memberships from anon, authenticated;
revoke all on public.room_join_attempts from anon, authenticated;

revoke all on public.room_public_state from anon, authenticated;
revoke all on public.teams from anon, authenticated;
revoke all on public.room_players from anon, authenticated;
revoke all on public.private_player_state from anon, authenticated;
revoke all on public.game_events from anon, authenticated;

grant select on public.room_public_state to authenticated;
grant select on public.teams to authenticated;
grant select on public.room_players to authenticated;
grant select on public.private_player_state to authenticated;
grant select on public.game_events to authenticated;

revoke all on function public.is_room_member(uuid) from public, anon;
revoke all on function public.is_room_host(uuid) from public, anon;
revoke all on function public.can_read_private_player_state(uuid) from public, anon;

grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.is_room_host(uuid) to authenticated;
grant execute on function public.can_read_private_player_state(uuid) to authenticated;

create or replace function public.create_room(
  p_max_players integer default 8,
  p_team_count integer default 2,
  p_host_mode text default 'human',
  p_host_persona text default 'showman'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_room_id uuid;
  v_pin text;
  v_pin_hash text;
  v_studio_key text;
  v_studio_key_hash text;
  v_team_id uuid;
  v_index integer;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if p_max_players < 2 or p_max_players > 32 then
    raise exception 'INVALID_PLAYER_LIMIT';
  end if;

  if p_team_count < 2 or p_team_count > 4 then
    raise exception 'INVALID_TEAM_COUNT';
  end if;

  if p_host_mode not in ('human', 'pan-presja') then
    raise exception 'INVALID_HOST_MODE';
  end if;

  if p_host_persona not in ('showman', 'sarkasta', 'gentleman', 'bez-litosci') then
    raise exception 'INVALID_HOST_PERSONA';
  end if;

  -- Eight hexadecimal characters are shown only once to the room creator.
  loop
    v_pin := upper(encode(extensions.gen_random_bytes(4), 'hex'));
    v_pin_hash := encode(extensions.digest(v_pin, 'sha256'), 'hex');
    exit when not exists (
      select 1 from public.rooms r where r.pin_hash = v_pin_hash
    );
  end loop;

  loop
    v_studio_key := upper(encode(extensions.gen_random_bytes(24), 'hex'));
    v_studio_key_hash := encode(extensions.digest(v_studio_key, 'sha256'), 'hex');
    exit when not exists (
      select 1 from public.rooms r where r.studio_key_hash = v_studio_key_hash
    );
  end loop;

  insert into public.rooms (
    pin_hash, studio_key_hash, host_user_id,
    max_players, team_count, host_mode, host_persona
  )
  values (
    v_pin_hash, v_studio_key_hash, v_user_id,
    p_max_players, p_team_count, p_host_mode, p_host_persona
  )
  returning id into v_room_id;

  insert into public.room_public_state (
    room_id, status, max_players, team_count, host_mode, host_persona, expires_at
  )
  select id, status, max_players, team_count, host_mode, host_persona, expires_at
  from public.rooms
  where id = v_room_id;

  for v_index in 1..p_team_count loop
    insert into public.teams (room_id, name, sort_order)
    values (v_room_id, 'Drużyna ' || v_index, v_index);
  end loop;

  insert into public.room_memberships (room_id, user_id, role)
  values (v_room_id, v_user_id, 'host');

  return jsonb_build_object(
    'ok', true,
    'room_id', v_room_id,
    'pin', v_pin,
    'studio_key', v_studio_key,
    'expires_at', now() + interval '8 hours'
  );
end;
$$;

create or replace function public.join_room(
  p_pin text,
  p_nickname text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_existing public.room_memberships%rowtype;
  v_player_id uuid;
  v_existing_nickname text;
  v_nickname text := btrim(coalesce(p_nickname, ''));
  v_failed_attempts integer;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  delete from public.room_join_attempts a
  where a.user_id = v_user_id
    and a.attempted_at < now() - interval '1 day';

  if char_length(v_nickname) < 2 or char_length(v_nickname) > 20 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_NICKNAME');
  end if;

  select * into v_room
  from public.rooms r
  where r.pin_hash = encode(
    extensions.digest(upper(btrim(coalesce(p_pin, ''))), 'sha256'),
    'hex'
  )
  for update;

  if not found or v_room.expires_at <= now() then
    select count(*) into v_failed_attempts
    from public.room_join_attempts a
    where a.user_id = v_user_id
      and a.successful = false
      and a.attempted_at > now() - interval '10 minutes';

    if v_failed_attempts >= 8 then
      return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
    end if;

    insert into public.room_join_attempts (user_id, successful)
    values (v_user_id, false);
    return jsonb_build_object('ok', false, 'code', 'ROOM_NOT_AVAILABLE');
  end if;

  select * into v_existing
  from public.room_memberships m
  where m.room_id = v_room.id and m.user_id = v_user_id;

  if found then
    if v_existing.role = 'player' then
      select p.id, p.nickname
      into v_player_id, v_existing_nickname
      from public.room_players p
      where p.id = v_existing.player_id;

      return jsonb_build_object(
        'ok', true,
        'room_id', v_room.id,
        'player_id', v_player_id,
        'nickname', v_existing_nickname,
        'reconnected', true
      );
    end if;

    return jsonb_build_object('ok', false, 'code', 'ALREADY_MEMBER');
  end if;

  -- Reconnection is checked before throttling so a player who lost the network
  -- can re-enter their existing room after a previous typo or failed attempt.
  select count(*) into v_failed_attempts
  from public.room_join_attempts a
  where a.user_id = v_user_id
    and a.successful = false
    and a.attempted_at > now() - interval '10 minutes';

  if v_failed_attempts >= 8 then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  -- Existing players may reconnect after the host has started or paused the show.
  -- New participants can join only while the room is still in the lobby.
  if v_room.status <> 'lobby' then
    insert into public.room_join_attempts (user_id, successful)
    values (v_user_id, false);
    return jsonb_build_object('ok', false, 'code', 'ROOM_NOT_AVAILABLE');
  end if;

  if (
    select count(*)
    from public.room_memberships m
    where m.room_id = v_room.id and m.role = 'player'
  ) >= v_room.max_players then
    insert into public.room_join_attempts (user_id, successful)
    values (v_user_id, false);
    return jsonb_build_object('ok', false, 'code', 'ROOM_FULL');
  end if;

  if exists (
    select 1 from public.room_players p
    where p.room_id = v_room.id and lower(p.nickname) = lower(v_nickname)
  ) then
    return jsonb_build_object('ok', false, 'code', 'NICKNAME_TAKEN');
  end if;

  insert into public.room_players (room_id, nickname)
  values (v_room.id, v_nickname)
  returning id into v_player_id;

  insert into public.room_memberships (room_id, user_id, role, player_id)
  values (v_room.id, v_user_id, 'player', v_player_id);

  insert into public.room_join_attempts (user_id, successful)
  values (v_user_id, true);

  return jsonb_build_object(
    'ok', true,
    'room_id', v_room.id,
    'player_id', v_player_id,
    'nickname', v_nickname,
    'reconnected', false
  );
end;
$$;


create or replace function public.authorize_studio(
  p_room_id uuid,
  p_studio_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.room_memberships%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.rooms r
    where r.id = p_room_id
      and r.studio_key_hash = encode(
        extensions.digest(upper(btrim(coalesce(p_studio_key, ''))), 'sha256'),
        'hex'
      )
      and r.expires_at > now()
  ) then
    return jsonb_build_object('ok', false, 'code', 'INVALID_STUDIO_KEY');
  end if;

  select * into v_existing
  from public.room_memberships m
  where m.room_id = p_room_id and m.user_id = v_user_id;

  if found then
    if v_existing.role in ('host', 'studio') then
      return jsonb_build_object('ok', true, 'already_authorized', true);
    end if;

    return jsonb_build_object('ok', false, 'code', 'PLAYER_SESSION_ALREADY_ACTIVE');
  end if;

  insert into public.room_memberships (room_id, user_id, role)
  values (p_room_id, v_user_id, 'studio');

  return jsonb_build_object('ok', true, 'already_authorized', false);
end;
$$;

create or replace function public.auto_assign_room_players(
  p_room_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_status text;
  v_team_count integer;
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  select status, team_count
  into v_status, v_team_count
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if v_status <> 'lobby' then
    raise exception 'ROOM_ALREADY_STARTED';
  end if;

  with ordered_players as (
    select p.id, row_number() over (order by random()) as position
    from public.room_players p
    where p.room_id = p_room_id
  ),
  ordered_teams as (
    select t.id, row_number() over (order by t.sort_order) as position
    from public.teams t
    where t.room_id = p_room_id
  ),
  assignments as (
    select
      op.id as player_id,
      ot.id as team_id
    from ordered_players op
    join ordered_teams ot
      on ot.position = ((op.position - 1) % v_team_count) + 1
  )
  update public.room_players p
  set team_id = a.team_id
  from assignments a
  where p.id = a.player_id;
end;
$$;

create or replace function public.assign_player_team(
  p_room_id uuid,
  p_player_id uuid,
  p_team_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if not exists (
    select 1 from public.room_players p
    where p.id = p_player_id and p.room_id = p_room_id
  ) then
    raise exception 'PLAYER_NOT_IN_ROOM';
  end if;

  if p_team_id is not null and not exists (
    select 1 from public.teams t
    where t.id = p_team_id and t.room_id = p_room_id
  ) then
    raise exception 'TEAM_NOT_IN_ROOM';
  end if;

  update public.room_players
  set team_id = p_team_id
  where id = p_player_id and room_id = p_room_id;
end;
$$;

create or replace function public.update_room_configuration(
  p_room_id uuid,
  p_max_players integer,
  p_team_count integer,
  p_host_mode text,
  p_host_persona text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_room public.rooms%rowtype;
  v_index integer;
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if v_room.status <> 'lobby' then
    raise exception 'ROOM_ALREADY_STARTED';
  end if;

  if p_max_players < 2 or p_max_players > 32
    or p_team_count < 2 or p_team_count > 4 then
    raise exception 'INVALID_CONFIGURATION';
  end if;

  if (
    select count(*) from public.room_memberships m
    where m.room_id = p_room_id and m.role = 'player'
  ) > p_max_players then
    raise exception 'PLAYER_LIMIT_BELOW_CURRENT_COUNT';
  end if;

  if p_host_mode not in ('human', 'pan-presja')
    or p_host_persona not in ('showman', 'sarkasta', 'gentleman', 'bez-litosci') then
    raise exception 'INVALID_HOST_CONFIGURATION';
  end if;

  -- Only rebuild teams when the team count actually changes.
  -- Host/persona/player-capacity edits must not erase a valid team assignment.
  if p_team_count <> v_room.team_count then
    update public.room_players set team_id = null where room_id = p_room_id;
    delete from public.teams where room_id = p_room_id;

    for v_index in 1..p_team_count loop
      insert into public.teams (room_id, name, sort_order)
      values (p_room_id, 'Drużyna ' || v_index, v_index);
    end loop;
  end if;

  update public.rooms
  set max_players = p_max_players,
      team_count = p_team_count,
      host_mode = p_host_mode,
      host_persona = p_host_persona,
      updated_at = now()
  where id = p_room_id;

  update public.room_public_state
  set max_players = p_max_players,
      team_count = p_team_count,
      host_mode = p_host_mode,
      host_persona = p_host_persona
  where room_id = p_room_id;
end;
$$;

create or replace function public.set_room_status(
  p_room_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_current_status text;
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  select status into v_current_status
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if p_status not in ('lobby', 'in_progress', 'paused', 'finished') then
    raise exception 'INVALID_ROOM_STATUS';
  end if;

  if v_current_status = 'finished' then
    raise exception 'ROOM_ALREADY_FINISHED';
  end if;

  if p_status = 'in_progress' and v_current_status not in ('lobby', 'paused') then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  if p_status = 'paused' and v_current_status <> 'in_progress' then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  if p_status = 'finished' and v_current_status not in ('in_progress', 'paused') then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  if p_status = 'in_progress' and v_current_status = 'lobby' then
    if (
      select count(*) from public.room_memberships m
      where m.room_id = p_room_id and m.role = 'player'
    ) < 2 then
      raise exception 'NOT_ENOUGH_PLAYERS';
    end if;

    if exists (
      select 1 from public.room_players p
      where p.room_id = p_room_id and p.team_id is null
    ) then
      raise exception 'UNASSIGNED_PLAYERS';
    end if;
  end if;

  update public.rooms
  set status = p_status, updated_at = now()
  where id = p_room_id;

  update public.room_public_state
  set status = p_status
  where room_id = p_room_id;
end;
$$;

create or replace function public.leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_membership public.room_memberships%rowtype;
begin
  select * into v_membership
  from public.room_memberships
  where room_id = p_room_id and user_id = auth.uid()
  for update;

  if not found then
    return;
  end if;

  if v_membership.role = 'host' then
    raise exception 'HOST_CANNOT_LEAVE_ROOM';
  end if;

  delete from public.room_memberships where id = v_membership.id;

  if v_membership.role = 'player' then
    delete from public.room_players where id = v_membership.player_id;
  end if;
end;
$$;

create or replace function public.set_player_private_state(
  p_room_id uuid,
  p_player_id uuid,
  p_private_kind text,
  p_private_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if char_length(coalesce(p_private_kind, '')) not between 1 and 48
    or jsonb_typeof(coalesce(p_private_payload, '{}'::jsonb)) <> 'object'
    or octet_length(coalesce(p_private_payload, '{}'::jsonb)::text) > 4096 then
    raise exception 'INVALID_PRIVATE_PAYLOAD';
  end if;

  if not exists (
    select 1 from public.room_players p
    where p.id = p_player_id and p.room_id = p_room_id
  ) then
    raise exception 'PLAYER_NOT_IN_ROOM';
  end if;

  insert into public.private_player_state (
    player_id, private_kind, private_payload, updated_at
  )
  values (
    p_player_id, p_private_kind, coalesce(p_private_payload, '{}'::jsonb), now()
  )
  on conflict (player_id) do update
    set private_kind = excluded.private_kind,
        private_payload = excluded.private_payload,
        updated_at = now();
end;
$$;

create or replace function public.record_public_event(
  p_room_id uuid,
  p_event_type text,
  p_public_payload jsonb default '{}'::jsonb,
  p_actor_player_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_event_id bigint;
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if char_length(coalesce(p_event_type, '')) not between 1 and 64
    or jsonb_typeof(coalesce(p_public_payload, '{}'::jsonb)) <> 'object'
    or octet_length(coalesce(p_public_payload, '{}'::jsonb)::text) > 4096 then
    raise exception 'INVALID_EVENT';
  end if;

  if p_actor_player_id is not null and not exists (
    select 1 from public.room_players p
    where p.id = p_actor_player_id and p.room_id = p_room_id
  ) then
    raise exception 'PLAYER_NOT_IN_ROOM';
  end if;

  insert into public.game_events (
    room_id, actor_player_id, event_type, public_payload
  )
  values (
    p_room_id, p_actor_player_id, p_event_type,
    coalesce(p_public_payload, '{}'::jsonb)
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;

-- Only signed-in (including Supabase anonymous-auth) users may invoke room RPCs.
revoke all on function public.create_room(integer, integer, text, text) from public, anon;
revoke all on function public.join_room(text, text) from public, anon;
revoke all on function public.authorize_studio(uuid, text) from public, anon;
revoke all on function public.assign_player_team(uuid, uuid, uuid) from public, anon;
revoke all on function public.auto_assign_room_players(uuid) from public, anon;
revoke all on function public.update_room_configuration(uuid, integer, integer, text, text) from public, anon;
revoke all on function public.set_room_status(uuid, text) from public, anon;
revoke all on function public.leave_room(uuid) from public, anon;
revoke all on function public.set_player_private_state(uuid, uuid, text, jsonb) from public, anon;
revoke all on function public.record_public_event(uuid, text, jsonb, uuid) from public, anon;

grant execute on function public.create_room(integer, integer, text, text) to authenticated;
grant execute on function public.join_room(text, text) to authenticated;
grant execute on function public.authorize_studio(uuid, text) to authenticated;
grant execute on function public.assign_player_team(uuid, uuid, uuid) to authenticated;
grant execute on function public.auto_assign_room_players(uuid) to authenticated;
grant execute on function public.update_room_configuration(uuid, integer, integer, text, text) to authenticated;
grant execute on function public.set_room_status(uuid, text) to authenticated;
grant execute on function public.leave_room(uuid) to authenticated;
grant execute on function public.set_player_private_state(uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.record_public_event(uuid, text, jsonb, uuid) to authenticated;

-- Enable Postgres Changes for the safe public tables.
alter table public.room_public_state replica identity full;
alter table public.teams replica identity full;
alter table public.room_players replica identity full;
alter table public.game_events replica identity full;
alter table public.private_player_state replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table
        public.room_public_state,
        public.teams,
        public.room_players,
        public.game_events,
        public.private_player_state;
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;
