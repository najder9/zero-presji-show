-- Complete, team-scored Szpieg resolution.
-- Identification unlocks after a configurable minimum number of host questions (minimum 4).
alter table public.szpieg_rounds
  add column if not exists identification_min_questions integer not null default 4
    check (identification_min_questions >= 4),
  add column if not exists question_count integer not null default 0
    check (question_count >= 0),
  add column if not exists winner_team_id uuid references public.teams(id) on delete set null,
  add column if not exists outcome text check (outcome in ('spy_identified','spy_guess_correct','spy_identification_wrong','spy_guess_wrong'));

create or replace function public.create_szpieg_round(
  p_room_id uuid,
  p_location text,
  p_identification_min_questions integer
)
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
  if p_identification_min_questions is null or p_identification_min_questions < 4 or p_identification_min_questions > 30 then
    raise exception 'SZPIEG_IDENTIFICATION_THRESHOLD_INVALID';
  end if;
  if exists(select 1 from public.szpieg_rounds where room_id=p_room_id and status='running') then
    raise exception 'SZPIEG_ROUND_ALREADY_ACTIVE';
  end if;
  select array_agg(id order by joined_at,id) into v_players
    from public.room_players where room_id=p_room_id and team_id is not null;
  if coalesce(cardinality(v_players),0)<2 then raise exception 'SZPIEG_REQUIRES_TWO_PLAYERS'; end if;
  if (select count(distinct team_id) from public.room_players where id=any(v_players)) <> 2 then
    raise exception 'SZPIEG_REQUIRES_TWO_TEAMS';
  end if;
  select id into v_spy from public.room_players
    where id=any(v_players) order by random() limit 1;
  select coalesce(max(round_number),0)+1 into v_number
    from public.szpieg_rounds where room_id=p_room_id;
  insert into public.szpieg_rounds(room_id,round_number,player_ids,spy_player_id,location,created_by,identification_min_questions)
    values(p_room_id,v_number,v_players,v_spy,v_location,auth.uid(),p_identification_min_questions) returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
    values(p_room_id,'szpieg_round_prepared',jsonb_build_object(
      'round_number',v_round.round_number,'player_count',cardinality(v_players),
      'identification_min_questions',v_round.identification_min_questions,
      'status',v_round.status,'created_at',v_round.created_at));
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'round_number',v_round.round_number,
    'player_ids',to_jsonb(v_round.player_ids),'spy_player_id',v_round.spy_player_id,
    'location',v_round.location,'status',v_round.status,'created_at',v_round.created_at,
    'completed_at',v_round.completed_at,'identification_min_questions',v_round.identification_min_questions,
    'question_count',v_round.question_count,'winner_team_id',v_round.winner_team_id,'outcome',v_round.outcome);
end;
$$;

create or replace function public.create_szpieg_round(p_room_id uuid, p_location text)
returns jsonb language sql security definer
set search_path=public,pg_temp set row_security=off
as $
  select public.create_szpieg_round(p_room_id,p_location,4);
$;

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
    'completed_at',v_round.completed_at,'identification_min_questions',v_round.identification_min_questions,
    'question_count',v_round.question_count,'winner_team_id',v_round.winner_team_id,'outcome',v_round.outcome);
end;
$$;

-- Free-form activity is limited to questions and spoken answers. Attempts must go
-- through resolve_szpieg_attempt so they cannot be logged without resolving the round.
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
  if p_action_type not in ('question','answer') then raise exception 'SZPIEG_USE_RESOLUTION_FOR_ATTEMPTS'; end if;
  v_content:=btrim(regexp_replace(coalesce(p_content,''),'[[:space:]]+',' ','g'));
  if char_length(v_content) not between 1 and 300 then raise exception 'SZPIEG_ACTIVITY_CONTENT_REQUIRED'; end if;
  if p_actor_player_id is not null then
    if not (p_actor_player_id = any(v_round.player_ids)) then raise exception 'SZPIEG_PLAYER_NOT_IN_ROUND'; end if;
    select nickname into v_actor_name from public.room_players where id=p_actor_player_id;
  end if;
  if p_action_type='question' then
    update public.szpieg_rounds set question_count=question_count+1
      where id=p_round_id returning * into v_round;
  end if;
  v_event:=jsonb_build_object(
    'round_number',v_round.round_number,'action_type',p_action_type,
    'actor_player_id',p_actor_player_id,'actor_nickname',v_actor_name,
    'content',v_content,'created_at',clock_timestamp());
  insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'szpieg_activity',v_event);
  return v_event;
end;
$$;

create or replace function public.resolve_szpieg_attempt(
  p_round_id uuid,
  p_attempt_type text,
  p_actor_player_id uuid,
  p_guess text default null,
  p_target_player_id uuid default null
)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.szpieg_rounds%rowtype;
  v_actor public.room_players%rowtype;
  v_target public.room_players%rowtype;
  v_spy public.room_players%rowtype;
  v_question_count integer;
  v_correct boolean;
  v_winner_team_id uuid;
  v_loser_team_id uuid;
  v_content text;
  v_outcome text;
  v_reason text;
  v_event_id bigint;
  v_score integer;
begin
  select * into v_round from public.szpieg_rounds where id=p_round_id for update;
  if not found then raise exception 'SZPIEG_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if v_round.status <> 'running' then raise exception 'SZPIEG_ROUND_NOT_RUNNING'; end if;
  select * into v_spy from public.room_players where id=v_round.spy_player_id;
  if not found or v_spy.team_id is null then raise exception 'SZPIEG_SPY_TEAM_REQUIRED'; end if;
  select * into v_actor from public.room_players
    where id=p_actor_player_id and id=any(v_round.player_ids) and room_id=v_round.room_id;
  if not found or v_actor.team_id is null then raise exception 'SZPIEG_ACTOR_REQUIRED'; end if;
  if p_attempt_type not in ('spy_guess','spy_identification') then raise exception 'SZPIEG_INVALID_ATTEMPT_TYPE'; end if;

  if p_attempt_type='spy_guess' then
    if v_actor.id <> v_round.spy_player_id then raise exception 'SZPIEG_ONLY_SPY_CAN_GUESS_LOCATION'; end if;
    v_content:=btrim(regexp_replace(coalesce(p_guess,''),'[[:space:]]+',' ','g'));
    if char_length(v_content) not between 1 and 200 then raise exception 'SZPIEG_GUESS_REQUIRED'; end if;
    v_correct:=lower(v_content)=lower(v_round.location);
    v_outcome:=case when v_correct then 'spy_guess_correct' else 'spy_guess_wrong' end;
    v_reason:=case when v_correct then 'Szpieg odgadł lokalizację' else 'Szpieg błędnie odgadł lokalizację' end;
    v_winner_team_id:=case when v_correct then v_spy.team_id
      else (select team_id from public.room_players where id=any(v_round.player_ids)
        and team_id<>v_spy.team_id order by joined_at,id limit 1) end;
  else
    if v_actor.id = v_round.spy_player_id then raise exception 'SZPIEG_SPY_CANNOT_IDENTIFY_SELF'; end if;
    v_question_count:=v_round.question_count;
    if v_question_count < v_round.identification_min_questions then
      raise exception 'SZPIEG_IDENTIFICATION_LOCKED:%',v_round.identification_min_questions;
    end if;
    select * into v_target from public.room_players
      where id=p_target_player_id and id=any(v_round.player_ids) and room_id=v_round.room_id;
    if not found then raise exception 'SZPIEG_TARGET_REQUIRED'; end if;
    v_correct:=v_target.id=v_round.spy_player_id;
    v_content:=v_target.nickname;
    v_outcome:=case when v_correct then 'spy_identified' else 'spy_identification_wrong' end;
    v_reason:=case when v_correct then 'Drużyna prawidłowo wskazała szpiega' else 'Drużyna błędnie wskazała szpiega' end;
    v_winner_team_id:=case when v_correct then v_actor.team_id
      else (select team_id from public.room_players where id=any(v_round.player_ids)
        and team_id<>v_actor.team_id order by joined_at,id limit 1) end;
  end if;
  if v_winner_team_id is null then raise exception 'SZPIEG_TWO_TEAMS_REQUIRED'; end if;
  v_loser_team_id:=case when v_winner_team_id=v_spy.team_id then
    (select team_id from public.room_players where id=any(v_round.player_ids) and team_id<>v_spy.team_id order by joined_at,id limit 1)
    else v_spy.team_id end;

  update public.szpieg_rounds set status='completed',completed_at=clock_timestamp(),
    winner_team_id=v_winner_team_id,outcome=v_outcome where id=p_round_id returning * into v_round;

  select score into v_score from public.game_scores
    where room_id=v_round.room_id and team_id=v_winner_team_id for update;
  if not found then raise exception 'SCORE_ROW_NOT_FOUND'; end if;
  if v_score > 999994 then raise exception 'SCORE_LIMIT_EXCEEDED'; end if;
  update public.game_scores set score=score+5,updated_at=clock_timestamp()
    where room_id=v_round.room_id and team_id=v_winner_team_id;

  insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'szpieg_activity',jsonb_build_object(
      'round_number',v_round.round_number,'action_type',p_attempt_type,
      'actor_player_id',v_actor.id,'actor_nickname',v_actor.nickname,
      'content',v_content,'correct',v_correct,'created_at',clock_timestamp()));
  insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'score_adjusted',jsonb_build_object(
      'team_id',v_winner_team_id,'delta',5,'reason','Szpieg: ' || v_reason,
      'competition_key','szpieg','round_number',v_round.round_number))
    returning id into v_event_id;
  insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'szpieg_round_completed',jsonb_build_object(
      'round_number',v_round.round_number,'player_count',cardinality(v_round.player_ids),
      'status','completed','completed_at',v_round.completed_at,
      'spy_player_id',v_round.spy_player_id,'location',v_round.location,
      'winner_team_id',v_winner_team_id,'loser_team_id',v_loser_team_id,
      'outcome',v_outcome,'reason',v_reason,'points_awarded',5,
      'attempt_type',p_attempt_type,'attempt_correct',v_correct));
  return jsonb_build_object('id',v_round.id,'round_number',v_round.round_number,
    'status','completed','winner_team_id',v_winner_team_id,'loser_team_id',v_loser_team_id,
    'outcome',v_outcome,'correct',v_correct,'points_awarded',5,'score_event_id',v_event_id,
    'spy_player_id',v_round.spy_player_id,'location',v_round.location);
end;
$$;

revoke all on function public.create_szpieg_round(uuid,text,integer) from public,anon;
revoke all on function public.create_szpieg_round(uuid,text) from public,anon;
revoke all on function public.resolve_szpieg_attempt(uuid,text,uuid,text,uuid) from public,anon;
grant execute on function public.create_szpieg_round(uuid,text,integer) to authenticated;
grant execute on function public.create_szpieg_round(uuid,text) to authenticated;
grant execute on function public.resolve_szpieg_attempt(uuid,text,uuid,text,uuid) to authenticated;
