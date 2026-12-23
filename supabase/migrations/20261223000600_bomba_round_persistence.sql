-- Server-authoritative Bomba finale. The prompt stays host-private until role delivery is finalized.
create table public.bomba_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_one_id uuid not null references public.teams(id) on delete cascade,
  team_two_id uuid not null references public.teams(id) on delete cascade,
  score_one_at_start integer not null,
  score_two_at_start integer not null,
  duration_ms integer not null check (duration_ms >= 60000),
  started_at timestamptz not null default clock_timestamp(),
  active_team_index smallint not null default 0 check (active_team_index in (0,1)),
  current_prompt text not null,
  prompts_used integer not null default 1 check (prompts_used >= 1),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  status text not null default 'running' check (status in ('running','completed','aborted')),
  winner_team_id uuid references public.teams(id) on delete set null,
  revision integer not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (team_one_id, room_id) references public.teams(id, room_id) on delete cascade,
  foreign key (team_two_id, room_id) references public.teams(id, room_id) on delete cascade,
  check (team_one_id <> team_two_id),
  check (char_length(current_prompt) between 1 and 500)
);
create unique index bomba_one_active_round_per_room
  on public.bomba_rounds(room_id) where status='running';
alter table public.bomba_rounds enable row level security;
revoke all on public.bomba_rounds from public, anon, authenticated;

create or replace function public.create_bomba_round(
  p_room_id uuid,p_team_one_id uuid,p_team_two_id uuid,
  p_starting_team_index smallint,p_first_prompt text
) returns jsonb
language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.bomba_rounds%rowtype;
  v_score_one integer;
  v_score_two integer;
  v_prompt text;
  v_duration integer;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  if p_team_one_id=p_team_two_id then raise exception 'BOMBA_TEAMS_MUST_DIFFER'; end if;
  if p_starting_team_index not in (0,1) then raise exception 'BOMBA_INVALID_STARTING_TEAM'; end if;
  v_prompt:=btrim(regexp_replace(coalesce(p_first_prompt,''),'[[:space:]]+',' ','g'));
  if char_length(v_prompt) not between 1 and 500 then raise exception 'BOMBA_PROMPT_REQUIRED'; end if;
  if not exists(select 1 from public.teams where id=p_team_one_id and room_id=p_room_id)
    or not exists(select 1 from public.teams where id=p_team_two_id and room_id=p_room_id)
  then raise exception 'BOMBA_INVALID_TEAMS'; end if;
  if exists(select 1 from public.bomba_rounds where room_id=p_room_id and status='running')
    then raise exception 'BOMBA_ROUND_ALREADY_ACTIVE'; end if;

  select coalesce(score,0) into v_score_one
  from public.game_scores where room_id=p_room_id and team_id=p_team_one_id;
  select coalesce(score,0) into v_score_two
  from public.game_scores where room_id=p_room_id and team_id=p_team_two_id;
  v_score_one:=coalesce(v_score_one,0);
  v_score_two:=coalesce(v_score_two,0);
  v_duration:=60000 + abs(v_score_one-v_score_two)*1000;

  insert into public.bomba_rounds(
    room_id,team_one_id,team_two_id,score_one_at_start,score_two_at_start,
    duration_ms,active_team_index,current_prompt,created_by
  ) values (
    p_room_id,p_team_one_id,p_team_two_id,v_score_one,v_score_two,
    v_duration,p_starting_team_index,v_prompt,auth.uid()
  ) returning * into v_round;

  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'bomba_round_prepared',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'score_one_at_start',v_round.score_one_at_start,'score_two_at_start',v_round.score_two_at_start,
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,
    'active_team_index',v_round.active_team_index,'prompts_used',v_round.prompts_used,
    'revision',v_round.revision
  ));
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_one_id',v_round.team_one_id,
    'team_two_id',v_round.team_two_id,'score_one_at_start',v_round.score_one_at_start,
    'score_two_at_start',v_round.score_two_at_start,'duration_ms',v_round.duration_ms,
    'started_at',v_round.started_at,'active_team_index',v_round.active_team_index,
    'current_prompt',v_round.current_prompt,'prompts_used',v_round.prompts_used,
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
    'started_at',v_round.started_at,'active_team_index',v_round.active_team_index,
    'current_prompt',v_round.current_prompt,'prompts_used',v_round.prompts_used,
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
  v_remaining integer;
  v_elapsed integer;
  v_next_prompt text;
begin
  select * into v_round from public.bomba_rounds where id=p_round_id for update;
  if not found then raise exception 'BOMBA_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'BOMBA_ROUND_NOT_RUNNING'; end if;

  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.started_at))*1000)::integer);
  v_remaining:=greatest(0,v_round.duration_ms-v_elapsed);
  if v_remaining=0 then
    update public.bomba_rounds set status='completed',
      winner_team_id=case when active_team_index=0 then team_two_id else team_one_id end,
      completed_at=v_now,revision=revision+1
    where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'bomba_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'active_team_index',v_round.active_team_index,
      'prompts_used',v_round.prompts_used,'attempt_count',v_round.attempt_count,
      'duration_ms',v_round.duration_ms,'started_at',v_round.started_at));
    return jsonb_build_object('expired',true,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;

  if coalesce(p_is_correct,false) then
    v_next_prompt:=btrim(regexp_replace(coalesce(p_next_prompt,''),'[[:space:]]+',' ','g'));
    if char_length(v_next_prompt) not between 1 and 500 then raise exception 'BOMBA_NEXT_PROMPT_REQUIRED'; end if;
  else
    v_next_prompt:=v_round.current_prompt;
  end if;

  update public.bomba_rounds set
    active_team_index=case when p_is_correct then (case when active_team_index=0 then 1 else 0 end) else active_team_index end,
    current_prompt=v_next_prompt,
    prompts_used=prompts_used+case when p_is_correct then 1 else 0 end,
    attempt_count=attempt_count+1,
    revision=revision+1
  where id=p_round_id returning * into v_round;

  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,case when p_is_correct then 'bomba_passed' else 'bomba_wrong_answer' end,
    jsonb_build_object('team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
      'active_team_index',v_round.active_team_index,'prompts_used',v_round.prompts_used,
      'attempt_count',v_round.attempt_count,'duration_ms',v_round.duration_ms,
      'started_at',v_round.started_at,'revision',v_round.revision));
  return jsonb_build_object('expired',false,'accepted',coalesce(p_is_correct,false),
    'active_team_index',v_round.active_team_index,'prompts_used',v_round.prompts_used,
    'attempt_count',v_round.attempt_count,'status',v_round.status,
    'revision',v_round.revision,'current_prompt',v_round.current_prompt);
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
  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.started_at))*1000)::integer);
  v_remaining:=greatest(0,v_round.duration_ms-v_elapsed);
  if v_remaining>0 then raise exception 'BOMBA_CLOCK_NOT_EXPIRED'; end if;
  update public.bomba_rounds set status='completed',
    winner_team_id=case when active_team_index=0 then team_two_id else team_one_id end,
    completed_at=v_now,revision=revision+1
  where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'bomba_round_completed',jsonb_build_object(
    'winner_team_id',v_round.winner_team_id,'active_team_index',v_round.active_team_index,
    'prompts_used',v_round.prompts_used,'attempt_count',v_round.attempt_count,
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at));
  return jsonb_build_object('status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'attempt_count',v_round.attempt_count);
end;
$$;

revoke all on function public.create_bomba_round(uuid,uuid,uuid,smallint,text) from public,anon;
revoke all on function public.get_active_bomba_round(uuid) from public,anon;
revoke all on function public.submit_bomba_answer(uuid,integer,boolean,text) from public,anon;
revoke all on function public.expire_bomba_round(uuid,integer) from public,anon;
grant execute on function public.create_bomba_round(uuid,uuid,uuid,smallint,text) to authenticated;
grant execute on function public.get_active_bomba_round(uuid) to authenticated;
grant execute on function public.submit_bomba_answer(uuid,integer,boolean,text) to authenticated;
grant execute on function public.expire_bomba_round(uuid,integer) to authenticated;
