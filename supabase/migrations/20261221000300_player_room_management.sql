-- Controlled participant removal and voluntary leave.
-- These actions update membership/roster atomically and leave an auditable public event.

create or replace function public.remove_room_player(
  p_room_id uuid,
  p_player_id uuid,
  p_reason text default 'host_removed'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_nickname text;
  v_team_id uuid;
  v_reason text := btrim(coalesce(p_reason, 'host_removed'));
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if char_length(v_reason) not between 1 and 160 then
    raise exception 'INVALID_REMOVAL_REASON';
  end if;

  perform 1 from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  select p.nickname, p.team_id
  into v_nickname, v_team_id
  from public.room_players p
  where p.id = p_player_id and p.room_id = p_room_id
  for update;

  if not found then
    raise exception 'PLAYER_NOT_IN_ROOM';
  end if;

  insert into public.game_events (room_id, event_type, public_payload)
  values (
    p_room_id,
    'player_removed',
    jsonb_build_object(
      'player_id', p_player_id,
      'nickname', v_nickname,
      'team_id', v_team_id,
      'reason', v_reason
    )
  );

  delete from public.room_memberships
  where room_id = p_room_id and player_id = p_player_id;

  delete from public.room_players
  where id = p_player_id and room_id = p_room_id;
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
  v_nickname text;
  v_team_id uuid;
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

  if v_membership.role = 'player' then
    select p.nickname, p.team_id
    into v_nickname, v_team_id
    from public.room_players p
    where p.id = v_membership.player_id
      and p.room_id = p_room_id;

    insert into public.game_events (room_id, event_type, public_payload)
    values (
      p_room_id,
      'player_left',
      jsonb_build_object(
        'player_id', v_membership.player_id,
        'nickname', v_nickname,
        'team_id', v_team_id,
        'reason', 'voluntary_leave'
      )
    );
  end if;

  delete from public.room_memberships where id = v_membership.id;

  if v_membership.role = 'player' then
    delete from public.room_players where id = v_membership.player_id;
  end if;
end;
$$;

revoke all on function public.remove_room_player(uuid, uuid, text) from public, anon;
grant execute on function public.remove_room_player(uuid, uuid, text) to authenticated;
