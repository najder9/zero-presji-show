-- Szpieg: host-led questions, spoken answers and guess attempts.
-- The activity stream is public because these actions are spoken aloud; secret role/location
-- remain exclusively in the private round table and are revealed only on completion.
create or replace function public.record_szpieg_activity(
  p_round_id uuid,
  p_action_type text,
  p_actor_player_id uuid,
  p_content text
)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.szpieg_rounds%rowtype;
  v_content text;
  v_actor_name text;
  v_event jsonb;
begin
  select * into v_round from public.szpieg_rounds where id=p_round_id for update;
  if not found then raise exception 'SZPIEG_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if v_round.status <> 'running' then raise exception 'SZPIEG_ROUND_NOT_RUNNING'; end if;
  if p_action_type not in ('question','answer','spy_guess','spy_identification') then
    raise exception 'SZPIEG_INVALID_ACTIVITY_TYPE';
  end if;
  v_content:=btrim(regexp_replace(coalesce(p_content,''),'[[:space:]]+',' ','g'));
  if char_length(v_content) not between 1 and 300 then raise exception 'SZPIEG_ACTIVITY_CONTENT_REQUIRED'; end if;
  if p_actor_player_id is not null then
    if not (p_actor_player_id = any(v_round.player_ids)) then raise exception 'SZPIEG_PLAYER_NOT_IN_ROUND'; end if;
    select nickname into v_actor_name from public.room_players where id=p_actor_player_id;
  end if;
  if p_action_type='spy_guess' and p_actor_player_id is distinct from v_round.spy_player_id then
    raise exception 'SZPIEG_ONLY_SPY_CAN_GUESS_LOCATION';
  end if;
  if p_action_type='spy_identification' and p_actor_player_id is not distinct from v_round.spy_player_id then
    raise exception 'SZPIEG_SPY_CANNOT_IDENTIFY_SELF';
  end if;
  v_event:=jsonb_build_object(
    'round_number',v_round.round_number,
    'action_type',p_action_type,
    'actor_player_id',p_actor_player_id,
    'actor_nickname',v_actor_name,
    'content',v_content,
    'created_at',clock_timestamp()
  );
  insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'szpieg_activity',v_event);
  return v_event;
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
      'status',v_round.status,'completed_at',v_round.completed_at,
      'spy_player_id',v_round.spy_player_id,'location',v_round.location));
  return jsonb_build_object('id',v_round.id,'round_number',v_round.round_number,
    'status',v_round.status,'completed_at',v_round.completed_at,
    'spy_player_id',v_round.spy_player_id,'location',v_round.location);
end;
$$;

revoke all on function public.record_szpieg_activity(uuid,text,uuid,text) from public,anon;
grant execute on function public.record_szpieg_activity(uuid,text,uuid,text) to authenticated;
