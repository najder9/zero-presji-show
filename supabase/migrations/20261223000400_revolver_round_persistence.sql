-- Server-authoritative Rewolwer rounds. Secret word is private to host and clue-givers.
create table public.revolver_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_one_id uuid not null references public.teams(id) on delete cascade,
  team_two_id uuid not null references public.teams(id) on delete cascade,
  clue_giver_one_id uuid not null references public.room_players(id) on delete cascade,
  clue_giver_two_id uuid not null references public.room_players(id) on delete cascade,
  secret_word text not null,
  active_team_index smallint not null default 0 check (active_team_index in (0,1)),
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
  check (clue_giver_one_id <> clue_giver_two_id),
  check (char_length(secret_word) between 1 and 80),
  check (secret_word !~ '[[:space:]]')
);
create unique index revolver_one_active_round_per_room
  on public.revolver_rounds(room_id) where status='running';
alter table public.revolver_rounds enable row level security;
revoke all on public.revolver_rounds from public, anon, authenticated;

create or replace function public.create_revolver_round(
  p_room_id uuid,p_team_one_id uuid,p_team_two_id uuid,
  p_clue_giver_one_id uuid,p_clue_giver_two_id uuid,p_secret_word text
) returns jsonb
language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype; v_secret text;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  if p_team_one_id=p_team_two_id then raise exception 'REVOLVER_TEAMS_MUST_DIFFER'; end if;
  if p_clue_giver_one_id=p_clue_giver_two_id then raise exception 'REVOLVER_CLUE_GIVERS_MUST_DIFFER'; end if;
  v_secret:=lower(btrim(regexp_replace(coalesce(p_secret_word,''),'^[[:punct:]]+|[[:punct:]]+
  if not exists(select 1 from public.teams where id=p_team_one_id and room_id=p_room_id)
    or not exists(select 1 from public.teams where id=p_team_two_id and room_id=p_room_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_one_id and room_id=p_room_id and team_id=p_team_one_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_two_id and room_id=p_room_id and team_id=p_team_two_id)
  then raise exception 'REVOLVER_INVALID_TEAM_OR_CLUE_GIVER'; end if;
  if exists(select 1 from public.revolver_rounds where room_id=p_room_id and status='running')
    then raise exception 'REVOLVER_ROUND_ALREADY_ACTIVE'; end if;
  insert into public.revolver_rounds(room_id,team_one_id,team_two_id,clue_giver_one_id,clue_giver_two_id,secret_word,created_by)
  values(p_room_id,p_team_one_id,p_team_two_id,p_clue_giver_one_id,p_clue_giver_two_id,
    v_secret,auth.uid()) returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'revolver_round_prepared',jsonb_build_object(
    'team_one_id',p_team_one_id,'team_two_id',p_team_two_id,
    'clue_giver_one_id',p_clue_giver_one_id,'clue_giver_two_id',p_clue_giver_two_id));
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'clue_giver_one_id',v_round.clue_giver_one_id,'clue_giver_two_id',v_round.clue_giver_two_id,
    'secret_word',v_round.secret_word,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.get_active_revolver_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.revolver_rounds
  where room_id=p_room_id order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'clue_giver_one_id',v_round.clue_giver_one_id,'clue_giver_two_id',v_round.clue_giver_two_id,
    'secret_word',v_round.secret_word,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.submit_revolver_guess(p_round_id uuid,p_expected_revision integer,p_guess text)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype; v_guess text;
begin
  select * into v_round from public.revolver_rounds where id=p_round_id for update;
  if not found then raise exception 'REVOLVER_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'REVOLVER_ROUND_NOT_RUNNING'; end if;
  v_guess:=lower(btrim(regexp_replace(coalesce(p_guess,''),'^[[:punct:]]+|[[:punct:]]+
  if v_guess='' or v_guess ~ '[[:space:]]' then raise exception 'REVOLVER_REQUIRES_ONE_WORD_GUESS'; end if;
  if v_guess=v_round.secret_word then
    update public.revolver_rounds set attempt_count=attempt_count+1,status='completed',
      winner_team_id=case when active_team_index=0 then team_one_id else team_two_id end,
      completed_at=clock_timestamp(),revision=revision+1 where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'revolver_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'attempt_count',v_round.attempt_count));
    return jsonb_build_object('correct',true,'active_team_index',v_round.active_team_index,
      'attempt_count',v_round.attempt_count,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;
  update public.revolver_rounds set attempt_count=attempt_count+1,
    active_team_index=case when active_team_index=0 then 1 else 0 end,
    revision=revision+1 where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'revolver_attempt_missed',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'active_team_index',v_round.active_team_index,'attempt_count',v_round.attempt_count));
  return jsonb_build_object('correct',false,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',null,
    'revision',v_round.revision);
end;
$$;

revoke all on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_revolver_round(uuid) from public,anon;
revoke all on function public.submit_revolver_guess(uuid,integer,text) from public,anon;
grant execute on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_revolver_round(uuid) to authenticated;
grant execute on function public.submit_revolver_guess(uuid,integer,text) to authenticated;
,'','g')));
  if v_secret is null or char_length(v_secret) not between 1 and 80
    or v_secret ~ '[[:space:]]' then raise exception 'REVOLVER_REQUIRES_ONE_WORD'; end if;
  if not exists(select 1 from public.teams where id=p_team_one_id and room_id=p_room_id)
    or not exists(select 1 from public.teams where id=p_team_two_id and room_id=p_room_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_one_id and room_id=p_room_id and team_id=p_team_one_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_two_id and room_id=p_room_id and team_id=p_team_two_id)
  then raise exception 'REVOLVER_INVALID_TEAM_OR_CLUE_GIVER'; end if;
  if exists(select 1 from public.revolver_rounds where room_id=p_room_id and status='running')
    then raise exception 'REVOLVER_ROUND_ALREADY_ACTIVE'; end if;
  insert into public.revolver_rounds(room_id,team_one_id,team_two_id,clue_giver_one_id,clue_giver_two_id,secret_word,created_by)
  values(p_room_id,p_team_one_id,p_team_two_id,p_clue_giver_one_id,p_clue_giver_two_id,
    lower(btrim(p_secret_word)),auth.uid()) returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'revolver_round_prepared',jsonb_build_object(
    'team_one_id',p_team_one_id,'team_two_id',p_team_two_id,
    'clue_giver_one_id',p_clue_giver_one_id,'clue_giver_two_id',p_clue_giver_two_id));
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'clue_giver_one_id',v_round.clue_giver_one_id,'clue_giver_two_id',v_round.clue_giver_two_id,
    'secret_word',v_round.secret_word,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.get_active_revolver_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.revolver_rounds
  where room_id=p_room_id order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'clue_giver_one_id',v_round.clue_giver_one_id,'clue_giver_two_id',v_round.clue_giver_two_id,
    'secret_word',v_round.secret_word,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.submit_revolver_guess(p_round_id uuid,p_expected_revision integer,p_guess text)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype; v_guess text;
begin
  select * into v_round from public.revolver_rounds where id=p_round_id for update;
  if not found then raise exception 'REVOLVER_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'REVOLVER_ROUND_NOT_RUNNING'; end if;
  v_guess:=lower(btrim(regexp_replace(coalesce(p_guess,''),'^[^[:alnum:]]+|[^[:alnum:]]+$','','g')));
  if v_guess='' or v_guess ~ '[[:space:]]' then raise exception 'REVOLVER_REQUIRES_ONE_WORD_GUESS'; end if;
  if v_guess=v_round.secret_word then
    update public.revolver_rounds set attempt_count=attempt_count+1,status='completed',
      winner_team_id=case when active_team_index=0 then team_one_id else team_two_id end,
      completed_at=clock_timestamp(),revision=revision+1 where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'revolver_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'attempt_count',v_round.attempt_count));
    return jsonb_build_object('correct',true,'active_team_index',v_round.active_team_index,
      'attempt_count',v_round.attempt_count,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;
  update public.revolver_rounds set attempt_count=attempt_count+1,
    active_team_index=case when active_team_index=0 then 1 else 0 end,
    revision=revision+1 where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'revolver_attempt_missed',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'active_team_index',v_round.active_team_index,'attempt_count',v_round.attempt_count));
  return jsonb_build_object('correct',false,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',null,
    'revision',v_round.revision);
end;
$$;

revoke all on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_revolver_round(uuid) from public,anon;
revoke all on function public.submit_revolver_guess(uuid,integer,text) from public,anon;
grant execute on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_revolver_round(uuid) to authenticated;
grant execute on function public.submit_revolver_guess(uuid,integer,text) to authenticated;
,'','g')));
  if v_guess='' or v_guess ~ '[[:space:]]' then raise exception 'REVOLVER_REQUIRES_ONE_WORD_GUESS'; end if;
  if v_guess=v_round.secret_word then
    update public.revolver_rounds set attempt_count=attempt_count+1,status='completed',
      winner_team_id=case when active_team_index=0 then team_one_id else team_two_id end,
      completed_at=clock_timestamp(),revision=revision+1 where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'revolver_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'attempt_count',v_round.attempt_count));
    return jsonb_build_object('correct',true,'active_team_index',v_round.active_team_index,
      'attempt_count',v_round.attempt_count,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;
  update public.revolver_rounds set attempt_count=attempt_count+1,
    active_team_index=case when active_team_index=0 then 1 else 0 end,
    revision=revision+1 where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'revolver_attempt_missed',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'active_team_index',v_round.active_team_index,'attempt_count',v_round.attempt_count));
  return jsonb_build_object('correct',false,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',null,
    'revision',v_round.revision);
end;
$$;

revoke all on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_revolver_round(uuid) from public,anon;
revoke all on function public.submit_revolver_guess(uuid,integer,text) from public,anon;
grant execute on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_revolver_round(uuid) to authenticated;
grant execute on function public.submit_revolver_guess(uuid,integer,text) to authenticated;
,'','g')));
  if v_secret is null or char_length(v_secret) not between 1 and 80
    or v_secret ~ '[[:space:]]' then raise exception 'REVOLVER_REQUIRES_ONE_WORD'; end if;
  if not exists(select 1 from public.teams where id=p_team_one_id and room_id=p_room_id)
    or not exists(select 1 from public.teams where id=p_team_two_id and room_id=p_room_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_one_id and room_id=p_room_id and team_id=p_team_one_id)
    or not exists(select 1 from public.room_players where id=p_clue_giver_two_id and room_id=p_room_id and team_id=p_team_two_id)
  then raise exception 'REVOLVER_INVALID_TEAM_OR_CLUE_GIVER'; end if;
  if exists(select 1 from public.revolver_rounds where room_id=p_room_id and status='running')
    then raise exception 'REVOLVER_ROUND_ALREADY_ACTIVE'; end if;
  insert into public.revolver_rounds(room_id,team_one_id,team_two_id,clue_giver_one_id,clue_giver_two_id,secret_word,created_by)
  values(p_room_id,p_team_one_id,p_team_two_id,p_clue_giver_one_id,p_clue_giver_two_id,
    lower(btrim(p_secret_word)),auth.uid()) returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'revolver_round_prepared',jsonb_build_object(
    'team_one_id',p_team_one_id,'team_two_id',p_team_two_id,
    'clue_giver_one_id',p_clue_giver_one_id,'clue_giver_two_id',p_clue_giver_two_id));
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'clue_giver_one_id',v_round.clue_giver_one_id,'clue_giver_two_id',v_round.clue_giver_two_id,
    'secret_word',v_round.secret_word,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.get_active_revolver_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.revolver_rounds
  where room_id=p_room_id order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('id',v_round.id,'room_id',v_round.room_id,
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'clue_giver_one_id',v_round.clue_giver_one_id,'clue_giver_two_id',v_round.clue_giver_two_id,
    'secret_word',v_round.secret_word,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',v_round.winner_team_id,
    'revision',v_round.revision,'created_at',v_round.created_at,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.submit_revolver_guess(p_round_id uuid,p_expected_revision integer,p_guess text)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp set row_security=off
as $$
declare v_round public.revolver_rounds%rowtype; v_guess text;
begin
  select * into v_round from public.revolver_rounds where id=p_round_id for update;
  if not found then raise exception 'REVOLVER_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'REVOLVER_ROUND_NOT_RUNNING'; end if;
  v_guess:=lower(btrim(regexp_replace(coalesce(p_guess,''),'^[^[:alnum:]]+|[^[:alnum:]]+$','','g')));
  if v_guess='' or v_guess ~ '[[:space:]]' then raise exception 'REVOLVER_REQUIRES_ONE_WORD_GUESS'; end if;
  if v_guess=v_round.secret_word then
    update public.revolver_rounds set attempt_count=attempt_count+1,status='completed',
      winner_team_id=case when active_team_index=0 then team_one_id else team_two_id end,
      completed_at=clock_timestamp(),revision=revision+1 where id=p_round_id returning * into v_round;
    insert into public.game_events(room_id,event_type,public_payload)
    values(v_round.room_id,'revolver_round_completed',jsonb_build_object(
      'winner_team_id',v_round.winner_team_id,'attempt_count',v_round.attempt_count));
    return jsonb_build_object('correct',true,'active_team_index',v_round.active_team_index,
      'attempt_count',v_round.attempt_count,'status',v_round.status,
      'winner_team_id',v_round.winner_team_id,'revision',v_round.revision);
  end if;
  update public.revolver_rounds set attempt_count=attempt_count+1,
    active_team_index=case when active_team_index=0 then 1 else 0 end,
    revision=revision+1 where id=p_round_id returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'revolver_attempt_missed',jsonb_build_object(
    'team_one_id',v_round.team_one_id,'team_two_id',v_round.team_two_id,
    'active_team_index',v_round.active_team_index,'attempt_count',v_round.attempt_count));
  return jsonb_build_object('correct',false,'active_team_index',v_round.active_team_index,
    'attempt_count',v_round.attempt_count,'status',v_round.status,'winner_team_id',null,
    'revision',v_round.revision);
end;
$$;

revoke all on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_active_revolver_round(uuid) from public,anon;
revoke all on function public.submit_revolver_guess(uuid,integer,text) from public,anon;
grant execute on function public.create_revolver_round(uuid,uuid,uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_active_revolver_round(uuid) to authenticated;
grant execute on function public.submit_revolver_guess(uuid,integer,text) to authenticated;
