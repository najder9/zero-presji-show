-- Server-authoritative Usta Usta rounds.
-- The prompt and word list are readable only through host-checked RPCs.
create table public.usta_usta_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_id uuid not null,
  guesser_player_id uuid not null,
  mouther_player_id uuid not null,
  prompt text not null,
  words text[] not null,
  guessed_word_indexes integer[] not null default array[]::integer[],
  duration_ms integer not null default 60000 check (duration_ms between 1000 and 600000),
  started_at timestamptz not null default clock_timestamp(),
  status text not null default 'running' check (status in ('running','completed','aborted')),
  revision integer not null default 0 check (revision >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  foreign key (guesser_player_id, room_id) references public.room_players(id, room_id) on delete cascade,
  foreign key (mouther_player_id, room_id) references public.room_players(id, room_id) on delete cascade,
  check (guesser_player_id <> mouther_player_id),
  check (cardinality(words) between 1 and 80),
  check (char_length(prompt) between 1 and 500)
);
create unique index usta_usta_one_active_round_per_room
  on public.usta_usta_rounds(room_id) where status = 'running';
alter table public.usta_usta_rounds enable row level security;
revoke all on public.usta_usta_rounds from public, anon, authenticated;

create or replace function public.create_usta_usta_round(
  p_room_id uuid, p_team_id uuid, p_guesser_player_id uuid,
  p_mouther_player_id uuid, p_prompt text, p_words text[]
) returns jsonb
language plpgsql security definer
set search_path = public, pg_temp set row_security = off
as $$
declare v_round public.usta_usta_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  if p_prompt is null or char_length(btrim(p_prompt)) not between 1 and 500
    or p_words is null or cardinality(p_words) not between 1 and 80
    or exists (select 1 from unnest(p_words) w where char_length(btrim(w)) = 0)
  then raise exception 'INVALID_USTA_USTA_PROMPT'; end if;
  if p_guesser_player_id = p_mouther_player_id then raise exception 'USTA_USTA_PLAYERS_MUST_DIFFER'; end if;
  if not exists (select 1 from public.room_players p where p.id=p_guesser_player_id and p.room_id=p_room_id and p.team_id=p_team_id)
    or not exists (select 1 from public.room_players p where p.id=p_mouther_player_id and p.room_id=p_room_id and p.team_id=p_team_id)
  then raise exception 'USTA_USTA_PLAYERS_MUST_BE_ON_TEAM'; end if;
  if exists (select 1 from public.usta_usta_rounds r where r.room_id=p_room_id and r.status='running') then
    raise exception 'USTA_USTA_ROUND_ALREADY_ACTIVE';
  end if;
  insert into public.usta_usta_rounds(room_id,team_id,guesser_player_id,mouther_player_id,prompt,words,created_by)
  values(p_room_id,p_team_id,p_guesser_player_id,p_mouther_player_id,btrim(p_prompt),p_words,auth.uid())
  returning * into v_round;
  insert into public.game_events(room_id,event_type,public_payload)
  values(p_room_id,'usta_usta_round_prepared',jsonb_build_object(
    'team_id',p_team_id,'guesser_player_id',p_guesser_player_id,
    'mouther_player_id',p_mouther_player_id,'word_count',cardinality(p_words),
    'duration_ms',v_round.duration_ms));
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_id',v_round.team_id,
    'guesser_player_id',v_round.guesser_player_id,'mouther_player_id',v_round.mouther_player_id,
    'prompt',v_round.prompt,'words',to_jsonb(v_round.words),
    'guessed_word_indexes',to_jsonb(v_round.guessed_word_indexes),
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,
    'status',v_round.status,'revision',v_round.revision,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.get_active_usta_usta_round(p_room_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp set row_security = off
as $$
declare v_round public.usta_usta_rounds%rowtype;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  select * into v_round from public.usta_usta_rounds
  where room_id=p_room_id and status='running'
  order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id',v_round.id,'room_id',v_round.room_id,'team_id',v_round.team_id,
    'guesser_player_id',v_round.guesser_player_id,'mouther_player_id',v_round.mouther_player_id,
    'prompt',v_round.prompt,'words',to_jsonb(v_round.words),
    'guessed_word_indexes',to_jsonb(v_round.guessed_word_indexes),
    'duration_ms',v_round.duration_ms,'started_at',v_round.started_at,
    'status',v_round.status,'revision',v_round.revision,'completed_at',v_round.completed_at);
end;
$$;

create or replace function public.submit_usta_usta_guess(
  p_round_id uuid,p_expected_revision integer,p_guess text
) returns jsonb language plpgsql security definer
set search_path = public, pg_temp set row_security = off
as $$
declare
  v_round public.usta_usta_rounds%rowtype;
  v_index integer;
  v_now timestamptz := clock_timestamp();
  v_score integer;
  v_event_id bigint;
  v_guess text := lower(btrim(regexp_replace(coalesce(p_guess,''),'^[^[:alnum:]]+|[^[:alnum:]]+$','','g')));
begin
  select * into v_round from public.usta_usta_rounds where id=p_round_id for update;
  if not found then raise exception 'USTA_USTA_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'USTA_USTA_ROUND_NOT_RUNNING'; end if;
  if v_now >= v_round.started_at + make_interval(secs => v_round.duration_ms::numeric/1000) then
    update public.usta_usta_rounds set status='completed',completed_at=v_now,revision=revision+1 where id=p_round_id;
    return jsonb_build_object('accepted',false,'score_delta',0,'expired',true,'revision',v_round.revision+1);
  end if;
  select ordinality::integer into v_index
  from unnest(v_round.words) with ordinality as w(word,ordinality)
  where not (ordinality::integer-1 = any(v_round.guessed_word_indexes))
    and lower(regexp_replace(word,'^[^[:alnum:]]+|[^[:alnum:]]+$','','g'))=v_guess
  order by ordinality limit 1;
  if v_index is null then
    return jsonb_build_object('accepted',false,'score_delta',0,'expired',false,'revision',v_round.revision);
  end if;
  update public.usta_usta_rounds
  set guessed_word_indexes=array_append(guessed_word_indexes,v_index-1),revision=revision+1
  where id=p_round_id;
  update public.game_scores set score=score+1,updated_at=v_now
  where room_id=v_round.room_id and team_id=v_round.team_id
  returning score into v_score;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'score_adjusted',jsonb_build_object(
    'team_id',v_round.team_id,'delta',1,'reason','Usta Usta — odgadnięte słowo',
    'reverses_event_id',null))
  returning id into v_event_id;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'usta_usta_word_guessed',jsonb_build_object(
    'team_id',v_round.team_id,'score_delta',1,'guessed_word_index',v_index-1));
  return jsonb_build_object('accepted',true,'score_delta',1,'expired',false,
    'guessed_word_index',v_index-1,'score',v_score,'revision',v_round.revision+1,'event_id',v_event_id);
end;
$$;

create or replace function public.complete_usta_usta_round(p_round_id uuid,p_expected_revision integer)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp set row_security = off
as $$
declare v_round public.usta_usta_rounds%rowtype; v_now timestamptz:=clock_timestamp();
begin
  select * into v_round from public.usta_usta_rounds where id=p_round_id for update;
  if not found then raise exception 'USTA_USTA_ROUND_NOT_FOUND'; end if;
  if not public.is_room_host(v_round.room_id) then raise exception 'HOST_ONLY'; end if;
  if p_expected_revision is null or p_expected_revision<>v_round.revision then raise exception 'REVISION_CONFLICT'; end if;
  if v_round.status<>'running' then raise exception 'USTA_USTA_ROUND_NOT_RUNNING'; end if;
  update public.usta_usta_rounds set status='completed',completed_at=v_now,revision=revision+1 where id=p_round_id;
  insert into public.game_events(room_id,event_type,public_payload)
  values(v_round.room_id,'usta_usta_round_completed',jsonb_build_object(
    'team_id',v_round.team_id,'score',cardinality(v_round.guessed_word_indexes),
    'total_words',cardinality(v_round.words)));
  return jsonb_build_object('status','completed','revision',v_round.revision+1,
    'score',cardinality(v_round.guessed_word_indexes),'total_words',cardinality(v_round.words));
end;
$$;

revoke all on function public.create_usta_usta_round(uuid,uuid,uuid,uuid,text,text[]) from public,anon;
revoke all on function public.get_active_usta_usta_round(uuid) from public,anon;
revoke all on function public.submit_usta_usta_guess(uuid,integer,text) from public,anon;
revoke all on function public.complete_usta_usta_round(uuid,integer) from public,anon;
grant execute on function public.create_usta_usta_round(uuid,uuid,uuid,uuid,text,text[]) to authenticated;
grant execute on function public.get_active_usta_usta_round(uuid) to authenticated;
grant execute on function public.submit_usta_usta_guess(uuid,integer,text) to authenticated;
grant execute on function public.complete_usta_usta_round(uuid,integer) to authenticated;
