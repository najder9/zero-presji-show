-- Szpieg: one randomly dealt spy, shared private location for all other players.
-- Secret role/location are stored outside public room state and never enter game_events.
create table public.szpieg_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  round_number integer not null check (round_number > 0),
  player_ids uuid[] not null,
  spy_player_id uuid not null references public.room_players(id) on delete cascade,
  location text not null check (char_length(btrim(location)) between 1 and 200),
  status text not null default 'running' check (status in ('running','completed','aborted')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (room_id, round_number),
  check (cardinality(player_ids) >= 2),
  check (spy_player_id = any(player_ids))
);
create unique index szpieg_one_active_round_per_room
  on public.szpieg_rounds(room_id) where status='running';
alter table public.szpieg_rounds enable row level security;
revoke all on public.szpieg_rounds from public, anon, authenticated;

create or replace function public.create_szpieg_round(p_room_id uuid, p_location text)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_players uuid[];
  v_spy uuid;
  v_location text;
  v_round public.szpieg_rounds%rowtype;
  v_number integer;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  v_location:=btrim(regexp_replace(coalesce(p_location,''),'[[:space:]]+',' ','g'));
  if char_length(v_location) not between 1 and 200 then raise exception 'SZPIEG_LOCATION_REQUIRED'; end if;
  if exists(select 1 from public.szpieg_rounds where room_id=p_room_id and status='running') then
    raise exception 'SZPIEG_ROUND_ALREADY_ACTIVE';
  end if;
  select array_agg(id order by created_at,id) into v_players
    from public.room_players where room_id=p_room_id and team_id is not null;
  if coalesce(cardinality(v_players),0)<2 then raise exception 'SZPIEG_REQUIRES_TWO_PLAYERS'; end if;
  select id into v_spy from public.room_players
    where id=any(v_players) order by random() limit 1;
  select coalesce(max(round_number),0)+1 into v_number
    from public.szpieg_rounds where room_id=p_room_id;
  insert into public.szpieg_rounds(room_id,round_number,player_ids,spy_player_id,location,created_by)
    values(p_room_id,v_number,v_players,v_spy,v_location,auth.uid()) returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
    values(p_room_id,'szpieg_round_prepared',jsonb_build_object(
      'round_number',v_round.round_number,'player_count',cardinality(v_players),
      'status',v_round.status,'created_at',v_round.created_at));
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'round_number',v_round.round_number,
    'player_ids',to_jsonb(v_round.player_ids),'spy_player_id',v_round.spy_player_id,
    'location',v_round.location,'status',v_round.status,'created_at',v_round.created_at,
    'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.get_active_szpieg_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.szpieg_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.szpieg_rounds
    where room_id=p_room_id order by round_number desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'round_number',v_round.round_number,
    'player_ids',to_jsonb(v_round.player_ids),'spy_player_id',v_round.spy_player_id,
    'location',v_round.location,'status',v_round.status,'created_at',v_round.created_at,
    'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.complete_szpieg_round(p_round_id uuid)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.szpieg_rounds%rowtype;
begin
  select * into v_round from public.szpieg_rounds where id=p_round_id for update;
  if not found then raise exception 'SZPIEG_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if v_round.status<>'running' then raise exception 'SZPIEG_ROUND_NOT_RUNNING'; end if;
  update public.szpieg_rounds set status='completed',completed_at=clock_timestamp()
    where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'szpieg_round_completed',jsonb_build_object(
      'round_number',v_round.round_number,'player_count',cardinality(v_round.player_ids),
      'status',v_round.status,'completed_at',v_round.completed_at));
  return jsonb_build_object('id',v_round.id,'round_number',v_round.round_number,
    'status',v_round.status,'completed_at',v_round.completed_at);
end;
$$;

revoke all on function public.create_szpieg_round(uuid,text) from public,anon;
revoke all on function public.get_active_szpieg_round(uuid) from public,anon;
revoke all on function public.complete_szpieg_round(uuid) from public,anon;
grant execute on function public.create_szpieg_round(uuid,text) to authenticated;
grant execute on function public.get_active_szpieg_round(uuid) to authenticated;
grant execute on function public.complete_szpieg_round(uuid) to authenticated;
