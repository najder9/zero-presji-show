-- Server-authoritative one-minute turns for Gra na P.
create table public.gra_na_p_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  clue_giver_id uuid not null references public.room_players(id) on delete cascade,
  target_word text not null,
  duration_ms integer not null default 60000 check (duration_ms = 60000),
  started_at timestamptz not null default clock_timestamp(),
  correct_count integer not null default 0 check (correct_count >= 0),
  forfeited_count integer not null default 0 check (forfeited_count >= 0),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  status text not null default 'running' check (status in ('running','completed','aborted')),
  revision integer not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  check (char_length(target_word) between 1 and 120),
  check (cardinality(regexp_split_to_array(btrim(target_word), '[[:space:]]+')) = 1)
);
create unique index gra_na_p_one_active_round_per_room
  on public.gra_na_p_rounds(room_id) where status='running';
alter table public.gra_na_p_rounds enable row level security;
revoke all on public.gra_na_p_rounds from public, anon, authenticated;

create or replace function public.create_gra_na_p_round(
  p_room_id uuid,p_team_id uuid,p_clue_giver_id uuid,p_target_word text
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.gra_na_p_rounds%rowtype;
  v_target text;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  v_target:=btrim(regexp_replace(coalesce(p_target_word,''),'[[:space:]]+',' ','g'));
  if char_length(v_target) not between 1 and 120
    or cardinality(regexp_split_to_array(v_target,'[[:space:]]+'))<>1
  then raise exception 'GRA_NA_P_TARGET_MUST_BE_ONE_WORD'; end if;
  if not exists(select 1 from public.teams where id=p_team_id and room_id=p_room_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_id and room_id=p_room_id and team_id=p_team_id)
  then raise exception 'GRA_NA_P_INVALID_PLAYER_OR_TEAM'; end if;
  if exists(select 1 from public.gra_na_p_rounds where room_id=p_room_id and status='running')
    then raise exception 'GRA_NA_P_ROUND_ALREADY_ACTIVE'; end if;

  insert into public.gra_na_p_rounds(room_id,team_id,clue_giver_id,target_word,created_by)
  values(p_room_id,p_team_id,p_clue_giver_id,v_target,auth.uid())
  returning * into v_round;

  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'gra_na_p_round_prepared',jsonb_build_object(
    'team_id',v_round.team_id,'clue_giver_id',v_round.clue_giver_id,
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,
    'correct_count',v_round.correct_count,'forfeited_count',v_round.forfeited_count,
    'attempt_count',v_round.attempt_count,'revision',v_round.revision
  ));
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_id',v_round.team_id,
    'clue_giver_id',v_round.clue_giver_id,'target_word',v_round.target_word,
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,
    'correct_count',v_round.correct_count,'forfeited_count',v_round.forfeited_count,
    'attempt_count',v_round.attempt_count,'status',v_round.status,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at
  );
end;
$$;

create or replace function public.get_active_gra_na_p_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.gra_na_p_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.gra_na_p_rounds
  where room_id=p_room_id order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_id',v_round.team_id,
    'clue_giver_id',v_round.clue_giver_id,'target_word',v_round.target_word,
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,
    'correct_count',v_round.correct_count,'forfeited_count',v_round.forfeited_count,
    'attempt_count',v_round.attempt_count,'status',v_round.status,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at
  );
end;
$$;

create or replace function public.submit_gra_na_p_event(
  p_round_id uuid,p_expected_revision integer,p_event_type text,p_next_target text
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.gra_na_p_rounds%rowtype;
  v_now timestamptz:=clock_timestamp();
  v_elapsed integer;
  v_remaining integer;
  v_target text;
begin
  select * into v_round from public.gra_na_p_rounds where id=p_round_id for update;
  if not found then raise exception 'GRA_NA_P_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'GRA_NA_P_ROUND_NOT_RUNNING'; end if;

  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.started_at))*1000)::integer);
  v_remaining:=greatest(0,v_round.duration_ms-v_elapsed);
  if v_remaining=0 then
    update public.gra_na_p_rounds set status='completed',completed_at=v_now,revision=revision+1
    where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'gra_na_p_round_completed',jsonb_build_object(
      'team_id',v_round.team_id,'clue_giver_id',v_round.clue_giver_id,
      'correct_count',v_round.correct_count,'forfeited_count',v_round.forfeited_count,
      'attempt_count',v_round.attempt_count,'duration_ms',v_round.duration_ms,
      'started_at',v_round.started_at,'revision',v_round.revision));
    return jsonb_build_object('expired',true,'status',v_round.status,'revision',v_round.revision);
  end if;

  if p_event_type not in ('correct','forfeit') then raise exception 'GRA_NA_P_INVALID_EVENT_TYPE'; end if;
  v_target:=btrim(regexp_replace(coalesce(p_next_target,''),'[[:space:]]+',' ','g'));
  if char_length(v_target) not between 1 and 120
    or cardinality(regexp_split_to_array(v_target,'[[:space:]]+'))<>1
  then raise exception 'GRA_NA_P_TARGET_MUST_BE_ONE_WORD'; end if;

  update public.gra_na_p_rounds set
    target_word=v_target,
    correct_count=correct_count+case when p_event_type='correct' then 1 else 0 end,
    forfeited_count=forfeited_count+case when p_event_type='forfeit' then 1 else 0 end,
    attempt_count=attempt_count+1,revision=revision+1
  where id=p_round_id returning * into v_round;

  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,case when p_event_type='correct' then 'gra_na_p_correct' else 'gra_na_p_forfeited' end,
    jsonb_build_object('team_id',v_round.team_id,'clue_giver_id',v_round.clue_giver_id,
      'correct_count',v_round.correct_count,'forfeited_count',v_round.forfeited_count,
      'attempt_count',v_round.attempt_count,'duration_ms',v_round.duration_ms,
      'started_at',v_round.started_at,'revision',v_round.revision));
  return jsonb_build_object('expired',false,'event_type',p_event_type,
    'target_word',v_round.target_word,'correct_count',v_round.correct_count,
    'forfeited_count',v_round.forfeited_count,'attempt_count',v_round.attempt_count,
    'revision',v_round.revision);
end;
$$;

create or replace function public.expire_gra_na_p_round(p_round_id uuid,p_expected_revision integer)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare
  v_round public.gra_na_p_rounds%rowtype;
  v_now timestamptz:=clock_timestamp();
  v_elapsed integer;
begin
  select * into v_round from public.gra_na_p_rounds where id=p_round_id for update;
  if not found then raise exception 'GRA_NA_P_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'GRA_NA_P_ROUND_NOT_RUNNING'; end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_round.started_at))*1000)::integer);
  if v_elapsed<v_round.duration_ms then raise exception 'GRA_NA_P_CLOCK_NOT_EXPIRED'; end if;
  update public.gra_na_p_rounds set status='completed',completed_at=v_now,revision=revision+1
  where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'gra_na_p_round_completed',jsonb_build_object(
    'team_id',v_round.team_id,'clue_giver_id',v_round.clue_giver_id,
    'correct_count',v_round.correct_count,'forfeited_count',v_round.forfeited_count,
    'attempt_count',v_round.attempt_count,'duration_ms',v_round.duration_ms,
    'started_at',v_round.started_at,'revision',v_round.revision));
  return jsonb_build_object('status',v_round.status,'correct_count',v_round.correct_count,
    'forfeited_count',v_round.forfeited_count,'revision',v_round.revision);
end;
$$;

revoke all on function public.create_gra_na_p_round(uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_gra_na_p_round(uuid) from public,anon;
revoke all on function public.submit_gra_na_p_event(uuid,integer,text,text) from public,anon;
revoke all on function public.expire_gra_na_p_round(uuid,integer) from public,anon;
grant execute on function public.create_gra_na_p_round(uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_gra_na_p_round(uuid) to authenticated;
grant execute on function public.submit_gra_na_p_event(uuid,integer,text,text) to authenticated;
grant execute on function public.expire_gra_na_p_round(uuid,integer) to authenticated;
