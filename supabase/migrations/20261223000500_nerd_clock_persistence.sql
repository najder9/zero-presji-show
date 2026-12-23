-- Server-authoritative Gra Nerda (variant B): two cumulative 20-second team clocks.
create table public.nerd_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_one_id uuid not null references public.teams(id) on delete cascade,
  team_two_id uuid not null references public.teams(id) on delete cascade,
  question text not null,
  remaining_ms_one integer not null default 20000 check (remaining_ms_one between 0 and 20000),
  remaining_ms_two integer not null default 20000 check (remaining_ms_two between 0 and 20000),
  active_team_index smallint not null default 0 check (active_team_index in (0,1)),
  accepted_answers text[] not null default array[]::text[],
  attempt_count integer not null default 0 check (attempt_count >= 0),
  status text not null default 'running' check (status in ('running','completed','aborted')),
  winner_team_id uuid references public.teams(id) on delete set null,
  turn_started_at timestamptz not null default clock_timestamp(),
  revision integer not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (team_one_id, room_id) references public.teams(id, room_id) on delete cascade,
  foreign key (team_two_id, room_id) references public.teams(id, room_id) on delete cascade,
  check (team_one_id <> team_two_id),
  check (char_length(question) between 1 and 500)
);
create unique index nerd_one_active_round_per_room
  on public.nerd_rounds(room_id) where status='running';
alter table public.nerd_rounds enable row level security;
revoke all on public.nerd_rounds from public, anon, authenticated;

create or replace function public.create_nerd_round(p_room_id uuid,p_team_one_id uuid,p_team_two_id uuid,p_question text)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.nerd_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  if p_team_one_id=p_team_two_id then raise exception 'NERD_TEAMS_MUST_DIFFER'; end if;
  if char_length(btrim(coalesce(p_question,''))) not between 1 and 500 then raise exception 'NERD_QUESTION_REQUIRED'; end if;
  if not exists(select 1 from public.teams where id=p_team_one_id and room_id=p_room_id)
    or not exists(select 1 from public.teams where id=p_team_two_id and room_id=p_room_id)
  then raise exception 'NERD_INVALID_TEAMS'; end if;
  if exists(select 1 from public.nerd_rounds where room_id=p_room_id and status='running')
    then raise exception 'NERD_ROUND_ALREADY_ACTIVE'; end if;
  insert into public.nerd_rounds(room_id,team_one_id,team_two_id,question,created_by)
  values(p_room_id,p_team_one_id,p_team_two_id,btrim(p_question),auth.uid())
  returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'nerd_round_prepared',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'question',v_round.question,'active_team_index',v_round.active_team_index,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
    'turn_started_at',v_round.turn_started_at,'attempt_count',v_round.attempt_count));
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'question',v_round.question,'remaining_ms_one',v_round.remaining_ms_one,
    'remaining_ms_two',v_round.remaining_ms_two,'active_team_index',v_round.active_team_index,
    'accepted_answers',to_jsonb(v_round.accepted_answers),'attempt_count',v_round.attempt_count,
    'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'turn_started_at',v_round.turn_started_at,'revision',v_round.revision,
    'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.get_active_nerd_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.nerd_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.nerd_rounds
  where room_id=p_room_id order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'question',v_round.question,'remaining_ms_one',v_round.remaining_ms_one,
    'remaining_ms_two',v_round.remaining_ms_two,'active_team_index',v_round.active_team_index,
    'accepted_answers',to_jsonb(v_round.accepted_answers),'attempt_count',v_round.attempt_count,
    'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'turn_started_at',v_round.turn_started_at,'revision',v_round.revision,
    'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.submit_nerd_answer(
  p_round_id uuid,p_expected_revision integer,p_answer text,p_is_correct boolean
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.nerd_rounds%rowtype;
  v_now timestamptz:=clock_timestamp();
  v_elapsed integer;
  v_remaining integer;
  v_answer text;
  v_duplicate boolean;
  v_accepted boolean;
begin
  select * into v_round from public.nerd_rounds where id=p_round_id for update;
  if not found then raise exception 'NERD_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'NERD_ROUND_NOT_RUNNING'; end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.turn_started_at))*1000)::integer);
  if v_round.active_team_index=0 then
    v_remaining:=greatest(0,v_round.remaining_ms_one-v_elapsed);
  else
    v_remaining:=greatest(0,v_round.remaining_ms_two-v_elapsed);
  end if;
  if v_remaining=0 then
    update public.nerd_rounds set
      remaining_ms_one=case when active_team_index=0 then 0 else remaining_ms_one end,
      remaining_ms_two=case when active_team_index=1 then 0 else remaining_ms_two end,
      status='completed',
      winner_team_id=case when active_team_index=0 then team_two_id else team_one_id end,
      completed_at=v_now,revision=revision+1
    where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'nerd_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'team_one_id',v_round.team_one_id,
      'team_two_id',v_round.team_two_id,'attempt_count',v_round.attempt_count,
      'active_team_index',v_round.active_team_index,'turn_started_at',v_round.turn_started_at,
      'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two));
    return jsonb_build_object('accepted',false,'expired',true,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;
  v_answer:=lower(btrim(regexp_replace(regexp_replace(coalesce(p_answer,''),'^[[:punct:]]+','','g'),'[[:punct:]]+$','','g')));
  v_answer:=regexp_replace(v_answer,'[[:space:]]+',' ','g');
  if v_answer='' then raise exception 'NERD_ANSWER_EMPTY'; end if;
  v_duplicate:=v_answer=any(v_round.accepted_answers);
  v_accepted:=coalesce(p_is_correct,false) and not v_duplicate;
  update public.nerd_rounds set
    remaining_ms_one=case when active_team_index=0 then v_remaining else remaining_ms_one end,
    remaining_ms_two=case when active_team_index=1 then v_remaining else remaining_ms_two end,
    active_team_index=case when v_accepted then (case when active_team_index=0 then 1 else 0 end) else active_team_index end,
    accepted_answers=case when v_accepted then array_append(accepted_answers,v_answer) else accepted_answers end,
    attempt_count=attempt_count+1,turn_started_at=v_now,revision=revision+1
  where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'nerd_answer_resolved',jsonb_build_object(
    'accepted',v_accepted,'duplicate',v_duplicate,'team_one_id',v_round.team_one_id,
    'team_two_id',v_round.team_two_id,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'remaining_ms_one',v_round.remaining_ms_one,
    'remaining_ms_two',v_round.remaining_ms_two,'turn_started_at',v_round.turn_started_at,
    'accepted_count',cardinality(v_round.accepted_answers)));
  return jsonb_build_object('accepted',v_accepted,'duplicate',v_duplicate,'expired',false,
    'active_team_index',v_round.active_team_index,'attempt_count',v_round.attempt_count,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two,
    'accepted_answers',to_jsonb(v_round.accepted_answers),'status',v_round.status,
    'turn_started_at',v_round.turn_started_at,'revision',v_round.revision);
end;
$$;

create or replace function public.expire_nerd_round(p_round_id uuid,p_expected_revision integer)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.nerd_rounds%rowtype;
  v_now timestamptz:=clock_timestamp();
  v_elapsed integer;
  v_remaining integer;
begin
  select * into v_round from public.nerd_rounds where id=p_round_id for update;
  if not found then raise exception 'NERD_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'NERD_ROUND_NOT_RUNNING'; end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.turn_started_at))*1000)::integer);
  if v_round.active_team_index=0 then
    v_remaining:=greatest(0,v_round.remaining_ms_one-v_elapsed);
  else
    v_remaining:=greatest(0,v_round.remaining_ms_two-v_elapsed);
  end if;
  if v_remaining>0 then raise exception 'NERD_CLOCK_NOT_EXPIRED'; end if;
  update public.nerd_rounds set
    remaining_ms_one=case when active_team_index=0 then 0 else remaining_ms_one end,
    remaining_ms_two=case when active_team_index=1 then 0 else remaining_ms_two end,
    status='completed',
    winner_team_id=case when active_team_index=0 then team_two_id else team_one_id end,
    completed_at=v_now,revision=revision+1
  where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'nerd_round_completed',jsonb_build_object(
    'winner_team_id',v_round.winner_team_id,'team_one_id',v_round.team_one_id,
    'team_two_id',v_round.team_two_id,'attempt_count',v_round.attempt_count,
    'active_team_index',v_round.active_team_index,'turn_started_at',v_round.turn_started_at,
    'remaining_ms_one',v_round.remaining_ms_one,'remaining_ms_two',v_round.remaining_ms_two));
  return jsonb_build_object('status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'attempt_count',v_round.attempt_count);
end;
$$;

revoke all on function public.create_nerd_round(uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_nerd_round(uuid) from public,anon;
revoke all on function public.submit_nerd_answer(uuid,integer,text,boolean) from public,anon;
revoke all on function public.expire_nerd_round(uuid,integer) from public,anon;
grant execute on function public.create_nerd_round(uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_nerd_round(uuid) to authenticated;
grant execute on function public.submit_nerd_answer(uuid,integer,text,boolean) to authenticated;
grant execute on function public.expire_nerd_round(uuid,integer) to authenticated;
