-- Bomba finale: independent team clocks, team-wide guessing and describer rotation.
alter table public.bomba_rounds
  add column remaining_ms_one integer,
  add column remaining_ms_two integer,
  add column active_turn_started_at timestamptz,
  add column used_prompts text[] not null default '{}',
  add column team_one_turns integer not null default 0,
  add column team_two_turns integer not null default 0;

-- Preserve already-created rounds while converting the legacy shared timer.
update public.bomba_rounds
set remaining_ms_one = greatest(60000, 60000 + greatest(score_one_at_start, 0) * 1000),
    remaining_ms_two = greatest(60000, 60000 + greatest(score_two_at_start, 0) * 1000),
    active_turn_started_at = started_at,
    used_prompts = array[current_prompt],
    team_one_turns = case when active_team_index=0 then 1 else 0 end,
    team_two_turns = case when active_team_index=1 then 1 else 0 end
where remaining_ms_one is null;

alter table public.bomba_rounds
  alter column remaining_ms_one set not null,
  alter column remaining_ms_two set not null,
  alter column active_turn_started_at set not null,
  add constraint bomba_remaining_one_min check (remaining_ms_one >= 0),
  add constraint bomba_remaining_two_min check (remaining_ms_two >= 0);

create or replace function public.create_bomba_round(
  p_room_id uuid,
  p_team_one_id uuid,
  p_team_two_id uuid,
  p_starting_team_index smallint,
  p_describer_one_id uuid,
  p_guesser_one_id uuid,
  p_describer_two_id uuid,
  p_guesser_two_id uuid,
  p_first_prompt text
) returns jsonb
language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.bomba_rounds%rowtype;
  v_score_one integer;
  v_score_two integer;
  v_time_one integer;
  v_time_two integer;
  v_starting_index smallint;
  v_prompt text;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  if p_team_one_id=p_team_two_id then raise exception 'BOMBA_TEAMS_MUST_DIFFER'; end if;
  if p_starting_team_index not in (0,1) then raise exception 'BOMBA_INVALID_STARTING_TEAM'; end if;
  v_prompt:=btrim(regexp_replace(coalesce(p_first_prompt,''),'[[:space:]]+',' ','g'));
  if char_length(v_prompt) not between 1 and 500 then raise exception 'BOMBA_PROMPT_REQUIRED'; end if;
  if cardinality(regexp_split_to_array(v_prompt,'[[:space:]]+'))<>2
    then raise exception 'BOMBA_PROMPT_MUST_HAVE_TWO_WORDS'; end if;
  if not exists(select 1 from public.teams where id=p_team_one_id and room_id=p_room_id)
    or not exists(select 1 from public.teams where id=p_team_two_id and room_id=p_room_id)
    or not exists(select 1 from public.room_players where id=p_describer_one_id and room_id=p_room_id and team_id=p_team_one_id)
    or not exists(select 1 from public.room_players where id=p_describer_two_id and room_id=p_room_id and team_id=p_team_two_id)
  then raise exception 'BOMBA_INVALID_TEAM_OR_DESCRIBER'; end if;
  if p_describer_one_id=p_describer_two_id then raise exception 'BOMBA_DESCRIBERS_MUST_BE_DISTINCT'; end if;
  if exists(select 1 from public.bomba_rounds where room_id=p_room_id and status='running')
    then raise exception 'BOMBA_ROUND_ALREADY_ACTIVE'; end if;

  select coalesce(score,0) into v_score_one
  from public.game_scores where room_id=p_room_id and team_id=p_team_one_id;
  select coalesce(score,0) into v_score_two
  from public.game_scores where room_id=p_room_id and team_id=p_team_two_id;
  v_score_one:=coalesce(v_score_one,0);
  v_score_two:=coalesce(v_score_two,0);
  v_time_one:=60000 + greatest(v_score_one,0)*1000;
  v_time_two:=60000 + greatest(v_score_two,0)*1000;
  v_starting_index:=case when v_time_one>v_time_two then 0
    when v_time_two>v_time_one then 1 else p_starting_team_index end;

  insert into public.bomba_rounds(
    room_id,team_one_id,team_two_id,score_one_at_start,score_two_at_start,
    duration_ms,started_at,active_turn_started_at,remaining_ms_one,remaining_ms_two,
    active_team_index,current_prompt,used_prompts,team_one_turns,team_two_turns,
    describer_one_id,guesser_one_id,describer_two_id,guesser_two_id,created_by
  ) values (
    p_room_id,p_team_one_id,p_team_two_id,v_score_one,v_score_two,
    greatest(v_time_one,v_time_two),clock_timestamp(),clock_timestamp(),v_time_one,v_time_two,
    v_starting_index,v_prompt,array[v_prompt],
    case when v_starting_index=0 then 1 else 0 end,
    case when v_starting_index=1 then 1 else 0 end,
    p_describer_one_id,p_describer_one_id,p_describer_two_id,p_describer_two_id,auth.uid()
  ) returning * into v_round;

  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'bomba_round_prepared',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'describer_one_id',v_round.describer_one_id,'describer_two_id',v_round.describer_two_id,
    'score_one_at_start',v_round.score_one_at_start,'score_two_at_start',v_round.score_two_at_start,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
    'active_turn_started_at',v_round.active_turn_started_at,'duration_ms',v_round.duration_ms,
    'started_at',v_round.started_at,'active_team_index',v_round.active_team_index,
    'prompts_used',v_round.prompts_used,'revision',v_round.revision
  ));
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_one_id',v_round.team_one_id,
    'team_two_id',v_round.team_two_id,'score_one_at_start',v_round.score_one_at_start,
    'score_two_at_start',v_round.score_two_at_start,'duration_ms',v_round.duration_ms,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
    'active_turn_started_at',v_round.active_turn_started_at,'used_prompts',v_round.used_prompts,
    'started_at',v_round.started_at,'active_team_index',v_round.active_team_index,
    'current_prompt',v_round.current_prompt,'describer_one_id',v_round.describer_one_id,
    'guesser_one_id',v_round.guesser_one_id,'describer_two_id',v_round.describer_two_id,
    'guesser_two_id',v_round.guesser_two_id,'prompts_used',v_round.prompts_used,
    'attempt_count',v_round.attempt_count,'status',v_round.status,
    'winner_team_id',v_round.winner_team_id,'revision',v_round.revision,
    'created_at',v_round.created_at,'completed_at',v_round.completed_at
  );
end;
$$;

create or replace function public.get_active_bomba_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.bomba_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.bomba_rounds
  where room_id=p_room_id order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_one_id',v_round.team_one_id,
    'team_two_id',v_round.team_two_id,'score_one_at_start',v_round.score_one_at_start,
    'score_two_at_start',v_round.score_two_at_start,'duration_ms',v_round.duration_ms,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
    'active_turn_started_at',v_round.active_turn_started_at,'used_prompts',v_round.used_prompts,
    'started_at',v_round.started_at,'active_team_index',v_round.active_team_index,
    'current_prompt',v_round.current_prompt,'describer_one_id',v_round.describer_one_id,
    'guesser_one_id',v_round.guesser_one_id,'describer_two_id',v_round.describer_two_id,
    'guesser_two_id',v_round.guesser_two_id,'prompts_used',v_round.prompts_used,
    'attempt_count',v_round.attempt_count,'status',v_round.status,
    'winner_team_id',v_round.winner_team_id,'revision',v_round.revision,
    'created_at',v_round.created_at,'completed_at',v_round.completed_at
  );
end;
$$;

create or replace function public.submit_bomba_answer(
  p_round_id uuid,p_expected_revision integer,p_is_correct boolean,p_next_prompt text default null
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.bomba_rounds%rowtype;
  v_now timestamptz:=clock_timestamp();
  v_elapsed integer;
  v_remaining integer;
  v_next_prompt text;
  v_next_index smallint;
  v_current_describer uuid;
  v_next_describer uuid;
  v_team_id uuid;
  v_next_turn_count integer;
begin
  select * into v_round from public.bomba_rounds where id=p_round_id for update;
  if not found then raise exception 'BOMBA_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'BOMBA_ROUND_NOT_RUNNING'; end if;

  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.active_turn_started_at))*1000)::integer);
  v_remaining:=greatest(0,(case when v_round.active_team_index=0 then v_round.remaining_ms_one else v_round.remaining_ms_two end)-v_elapsed);
  if v_remaining=0 then
    update public.bomba_rounds set status='completed',
      remaining_ms_one=case when active_team_index=0 then 0 else remaining_ms_one end,
      remaining_ms_two=case when active_team_index=1 then 0 else remaining_ms_two end,
      winner_team_id=case when active_team_index=0 then team_two_id else team_one_id end,
      completed_at=v_now,revision=revision+1
    where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'bomba_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'active_team_index',v_round.active_team_index,
      'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
      'active_turn_started_at',v_round.active_turn_started_at,
      'prompts_used',v_round.prompts_used,'attempt_count',v_round.attempt_count));
    -- Bomba is the show finale: once a clock expires, finish the whole room.
    update public.rooms set status='finished',updated_at=v_now
      where id=v_round.room_id and status in ('in_progress','paused');
    update public.room_public_state set status='finished'
      where room_id=v_round.room_id and status<>'finished';
    return jsonb_build_object('expired',true,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;

  if coalesce(p_is_correct,false) then
    v_next_prompt:=btrim(regexp_replace(coalesce(p_next_prompt,''),'[[:space:]]+',' ','g'));
    if char_length(v_next_prompt) not between 1 and 500 then raise exception 'BOMBA_NEXT_PROMPT_REQUIRED'; end if;
    if cardinality(regexp_split_to_array(v_next_prompt,'[[:space:]]+'))<>2
      then raise exception 'BOMBA_PROMPT_MUST_HAVE_TWO_WORDS'; end if;
    if exists(select 1 from unnest(v_round.used_prompts) as p(value)
      where lower(p.value)=lower(v_next_prompt)) then raise exception 'BOMBA_PROMPT_ALREADY_USED'; end if;

    v_next_index:=case when v_round.active_team_index=0 then 1 else 0 end;
    v_team_id:=case when v_next_index=0 then v_round.team_one_id else v_round.team_two_id end;
    v_current_describer:=case when v_next_index=0 then v_round.describer_one_id else v_round.describer_two_id end;
    v_next_turn_count:=case when v_next_index=0 then v_round.team_one_turns else v_round.team_two_turns end;
    -- The configured first describer gets the team's first turn. Rotate only
    -- when this team has already held the bomb before.
    if v_next_turn_count>0 then
      with ordered as (
        select id,row_number() over(order by joined_at,id) as rn
        from public.room_players
        where room_id=v_round.room_id and team_id=v_team_id
      ), current_member as (
        select rn from ordered where id=v_current_describer
      )
      select member.id into v_next_describer
      from ordered member cross join current_member current
      order by (member.rn<=current.rn),member.rn
      limit 1;
      v_next_describer:=coalesce(v_next_describer,v_current_describer);
      if v_next_describer is null then
        select id into v_next_describer from public.room_players
        where room_id=v_round.room_id and team_id=v_team_id
        order by joined_at,id limit 1;
      end if;
    else
      v_next_describer:=v_current_describer;
    end if;
  else
    v_next_prompt:=v_round.current_prompt;
    v_next_index:=v_round.active_team_index;
    v_next_describer:=case when v_round.active_team_index=0 then v_round.describer_one_id else v_round.describer_two_id end;
  end if;

  update public.bomba_rounds set
    remaining_ms_one=case when active_team_index=0 then v_remaining else remaining_ms_one end,
    remaining_ms_two=case when active_team_index=1 then v_remaining else remaining_ms_two end,
    active_team_index=v_next_index,
    active_turn_started_at=case when p_is_correct then v_now else active_turn_started_at end,
    current_prompt=v_next_prompt,
    used_prompts=case when p_is_correct then array_append(used_prompts,v_next_prompt) else used_prompts end,
    describer_one_id=case when p_is_correct and v_next_index=0 then v_next_describer else describer_one_id end,
    guesser_one_id=case when p_is_correct and v_next_index=0 then v_next_describer else guesser_one_id end,
    describer_two_id=case when p_is_correct and v_next_index=1 then v_next_describer else describer_two_id end,
    guesser_two_id=case when p_is_correct and v_next_index=1 then v_next_describer else guesser_two_id end,
    team_one_turns=team_one_turns+case when p_is_correct and v_next_index=0 then 1 else 0 end,
    team_two_turns=team_two_turns+case when p_is_correct and v_next_index=1 then 1 else 0 end,
    prompts_used=prompts_used+case when p_is_correct then 1 else 0 end,
    attempt_count=attempt_count+1,
    revision=revision+1
  where id=p_round_id returning * into v_round;

  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,case when p_is_correct then 'bomba_passed' else 'bomba_wrong_answer' end,
    jsonb_build_object('team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
      'describer_one_id',v_round.describer_one_id,'describer_two_id',v_round.describer_two_id,
      'active_team_index',v_round.active_team_index,'remaining_ms_one',v_round.remaining_ms_one,
      'remaining_ms_two',v_round.remaining_ms_two,'active_turn_started_at',v_round.active_turn_started_at,
      'prompts_used',v_round.prompts_used,'attempt_count',v_round.attempt_count,
      'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,'revision',v_round.revision));
  return jsonb_build_object('expired',false,'accepted',coalesce(p_is_correct,false),
    'active_team_index',v_round.active_team_index,'prompts_used',v_round.prompts_used,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'revision',v_round.revision,
    'current_prompt',v_round.current_prompt,'remaining_ms_one',v_round.remaining_ms_one,
    'remaining_ms_two',v_round.remaining_ms_two,'active_turn_started_at',v_round.active_turn_started_at,
    'used_prompts',v_round.used_prompts,'describer_one_id',v_round.describer_one_id,
    'describer_two_id',v_round.describer_two_id);
end;
$$;

create or replace function public.expire_bomba_round(p_round_id uuid,p_expected_revision integer)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.bomba_rounds%rowtype;
  v_now timestamptz:=clock_timestamp();
  v_elapsed integer;
  v_remaining integer;
begin
  select * into v_round from public.bomba_rounds where id=p_round_id for update;
  if not found then raise exception 'BOMBA_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'BOMBA_ROUND_NOT_RUNNING'; end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.active_turn_started_at))*1000)::integer);
  v_remaining:=greatest(0,(case when v_round.active_team_index=0 then v_round.remaining_ms_one else v_round.remaining_ms_two end)-v_elapsed);
  if v_remaining>0 then raise exception 'BOMBA_CLOCK_NOT_EXPIRED'; end if;
  update public.bomba_rounds set status='completed',
    remaining_ms_one=case when active_team_index=0 then 0 else remaining_ms_one end,
    remaining_ms_two=case when active_team_index=1 then 0 else remaining_ms_two end,
    winner_team_id=case when active_team_index=0 then team_two_id else team_one_id end,
    completed_at=v_now,revision=revision+1
  where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'bomba_round_completed',jsonb_build_object(
    'winner_team_id',v_round.winner_team_id,'active_team_index',v_round.active_team_index,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
    'active_turn_started_at',v_round.active_turn_started_at,
    'prompts_used',v_round.prompts_used,'attempt_count',v_round.attempt_count));
  -- The winning team has won the entire show, not just the Bomba round.
  update public.rooms set status='finished',updated_at=v_now
    where id=v_round.room_id and status in ('in_progress','paused');
  update public.room_public_state set status='finished'
    where room_id=v_round.room_id and status<>'finished';
  return jsonb_build_object('status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'attempt_count',v_round.attempt_count);
end;
$$;

revoke all on function public.create_bomba_round(uuid,uuid,uuid,smallint,uuid,uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_bomba_round(uuid) from public,anon;
revoke all on function public.submit_bomba_answer(uuid,integer,boolean,text) from public,anon;
revoke all on function public.expire_bomba_round(uuid,integer) from public,anon;
grant execute on function public.create_bomba_round(uuid,uuid,uuid,smallint,uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_bomba_round(uuid) to authenticated;
grant execute on function public.submit_bomba_answer(uuid,integer,boolean,text) to authenticated;
grant execute on function public.expire_bomba_round(uuid,integer) to authenticated;
