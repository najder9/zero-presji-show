-- Public room event journal for auditable lobby and session changes.
-- The event payload contains only information safe for all room members.

create or replace function public.log_player_join_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  insert into public.game_events (room_id, event_type, public_payload)
  values (
    new.room_id,
    'player_joined',
    jsonb_build_object(
      'player_id', new.id,
      'nickname', new.nickname,
      'team_id', new.team_id
    )
  );
  return new;
end;
$$;

revoke all on function public.log_player_join_event() from public, anon, authenticated;

create trigger room_players_log_join
  after insert on public.room_players
  for each row
  execute function public.log_player_join_event();

create or replace function public.log_player_team_change_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if old.team_id is distinct from new.team_id then
    insert into public.game_events (room_id, event_type, public_payload)
    values (
      new.room_id,
      'player_team_changed',
      jsonb_build_object(
        'player_id', new.id,
        'nickname', new.nickname,
        'old_team_id', old.team_id,
        'team_id', new.team_id
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.log_player_team_change_event() from public, anon, authenticated;

create trigger room_players_log_team_change
  after update of team_id on public.room_players
  for each row
  execute function public.log_player_team_change_event();

create or replace function public.log_room_status_change_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if old.status is distinct from new.status then
    insert into public.game_events (room_id, event_type, public_payload)
    values (
      new.id,
      'room_status_changed',
      jsonb_build_object(
        'old_status', old.status,
        'status', new.status
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.log_room_status_change_event() from public, anon, authenticated;

create trigger rooms_log_status_change
  after update of status on public.rooms
  for each row
  execute function public.log_room_status_change_event();

create or replace function public.log_room_configuration_change_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if old.max_players is distinct from new.max_players
    or old.team_count is distinct from new.team_count
    or old.host_mode is distinct from new.host_mode
    or old.host_persona is distinct from new.host_persona then
    insert into public.game_events (room_id, event_type, public_payload)
    values (
      new.id,
      'room_configuration_changed',
      jsonb_build_object(
        'old', jsonb_build_object(
          'max_players', old.max_players,
          'team_count', old.team_count,
          'host_mode', old.host_mode,
          'host_persona', old.host_persona
        ),
        'new', jsonb_build_object(
          'max_players', new.max_players,
          'team_count', new.team_count,
          'host_mode', new.host_mode,
          'host_persona', new.host_persona
        )
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.log_room_configuration_change_event() from public, anon, authenticated;

create trigger rooms_log_configuration_change
  after update of max_players, team_count, host_mode, host_persona on public.rooms
  for each row
  execute function public.log_room_configuration_change_event();
