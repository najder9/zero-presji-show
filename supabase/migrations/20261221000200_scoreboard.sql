-- Generic, event-backed team scoreboard.
-- This layer stores points and corrections without defining any competition's rules.

create table public.game_scores (
  room_id uuid not null references public.rooms(id) on delete cascade,
  team_id uuid not null,
  score integer not null default 0 check (score between 0 and 999999),
  updated_at timestamptz not null default now(),
  primary key (room_id, team_id),
  constraint game_scores_team_same_room
    foreign key (team_id, room_id)
    references public.teams(id, room_id)
    on delete cascade
);

create index game_scores_room_order
  on public.game_scores (room_id, team_id);

insert into public.game_scores (room_id, team_id, score)
select t.room_id, t.id, 0
from public.teams t
on conflict (room_id, team_id) do nothing;

alter table public.game_scores enable row level security;

create policy "Room members can read scoreboard"
  on public.game_scores for select
  to authenticated
  using (public.is_room_member(room_id));

create or replace function public.ensure_team_score_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  insert into public.game_scores (room_id, team_id, score)
  values (new.room_id, new.id, 0)
  on conflict (room_id, team_id) do nothing;
  return new;
end;
$$;

revoke all on function public.ensure_team_score_row() from public, anon, authenticated;

create trigger teams_create_score_row
  after insert on public.teams
  for each row
  execute function public.ensure_team_score_row();

revoke all on public.game_scores from anon, authenticated;
grant select on public.game_scores to authenticated;

create or replace function public.adjust_team_score(
  p_room_id uuid,
  p_team_id uuid,
  p_delta integer,
  p_reason text,
  p_reverses_event_id bigint default null
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_current_score integer;
  v_original_event public.game_events%rowtype;
  v_original_delta integer;
  v_event_id bigint;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  if p_delta is null or p_delta = 0 or p_delta not between -1000 and 1000 then
    raise exception 'INVALID_SCORE_DELTA';
  end if;

  if char_length(v_reason) not between 1 and 160 then
    raise exception 'INVALID_SCORE_REASON';
  end if;

  perform 1 from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if not exists (
    select 1 from public.teams t
    where t.id = p_team_id and t.room_id = p_room_id
  ) then
    raise exception 'TEAM_NOT_IN_ROOM';
  end if;

  if p_reverses_event_id is not null then
    select * into v_original_event
    from public.game_events e
    where e.id = p_reverses_event_id
      and e.room_id = p_room_id
      and e.event_type = 'score_adjusted';

    if not found then
      raise exception 'SCORE_EVENT_NOT_FOUND';
    end if;

    if (v_original_event.public_payload ->> 'team_id')::uuid <> p_team_id then
      raise exception 'SCORE_EVENT_TEAM_MISMATCH';
    end if;

    if exists (
      select 1 from public.game_events e
      where e.room_id = p_room_id
        and e.event_type = 'score_adjusted'
        and e.public_payload ->> 'reverses_event_id' = p_reverses_event_id::text
    ) then
      raise exception 'SCORE_EVENT_ALREADY_REVERSED';
    end if;

    v_original_delta := (v_original_event.public_payload ->> 'delta')::integer;
    if p_delta <> -v_original_delta then
      raise exception 'INVALID_REVERSAL_DELTA';
    end if;
  end if;

  select score into v_current_score
  from public.game_scores
  where room_id = p_room_id and team_id = p_team_id
  for update;

  if not found then
    raise exception 'SCORE_ROW_NOT_FOUND';
  end if;

  if v_current_score + p_delta < 0 then
    raise exception 'SCORE_CANNOT_BE_NEGATIVE';
  end if;

  if v_current_score + p_delta > 999999 then
    raise exception 'SCORE_LIMIT_EXCEEDED';
  end if;

  update public.game_scores
  set score = score + p_delta, updated_at = now()
  where room_id = p_room_id and team_id = p_team_id;

  insert into public.game_events (room_id, event_type, public_payload)
  values (
    p_room_id,
    'score_adjusted',
    jsonb_build_object(
      'team_id', p_team_id,
      'delta', p_delta,
      'reason', v_reason,
      'reverses_event_id', p_reverses_event_id
    )
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;

revoke all on function public.adjust_team_score(uuid, uuid, integer, text, bigint)
  from public, anon;
grant execute on function public.adjust_team_score(uuid, uuid, integer, text, bigint)
  to authenticated;

alter table public.game_scores replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.game_scores;
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;
