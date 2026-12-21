-- AI-generated Merlin, Monro cards.
-- Model calls happen in the server route; the database authorizes, de-duplicates and delivers cards.

create extension if not exists unaccent with schema extensions;

create table public.merlin_ai_cards (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  character_name varchar(120) not null,
  normalized_character_name varchar(120) not null,
  category varchar(32) not null
    check (category in ('real_person', 'fictional_character')),
  aliases text[] not null default array[]::text[],
  forbidden_words text[] not null,
  assigned_player_id uuid references public.room_players(id) on delete set null,
  generated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check (char_length(btrim(character_name)) between 2 and 120),
  check (char_length(normalized_character_name) between 2 and 120),
  check (cardinality(forbidden_words) = 3),
  check (
    array_position(forbidden_words, '') is null
    and array_position(forbidden_words, null) is null
  ),
  check (cardinality(aliases) <= 6)
);

create index merlin_ai_cards_room_created
  on public.merlin_ai_cards (room_id, created_at desc);

create table public.merlin_ai_card_names (
  room_id uuid not null references public.rooms(id) on delete cascade,
  normalized_name varchar(120) not null,
  display_name varchar(120) not null,
  card_id uuid not null references public.merlin_ai_cards(id) on delete cascade,
  is_alias boolean not null default false,
  primary key (room_id, normalized_name)
);

create index merlin_ai_card_names_card
  on public.merlin_ai_card_names (card_id);

create table public.merlin_ai_generation_attempts (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  host_user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index merlin_ai_generation_attempts_rate
  on public.merlin_ai_generation_attempts (room_id, attempted_at desc);

alter table public.merlin_ai_cards enable row level security;
alter table public.merlin_ai_card_names enable row level security;
alter table public.merlin_ai_generation_attempts enable row level security;
revoke all on public.merlin_ai_cards from public, anon, authenticated;
revoke all on public.merlin_ai_card_names from public, anon, authenticated;
revoke all on public.merlin_ai_generation_attempts from public, anon, authenticated;

create or replace function public.normalize_merlin_character_name(p_value text)
returns text
language sql
stable
set search_path = public, extensions, pg_temp
as $$
  select regexp_replace(
    lower(extensions.unaccent(btrim(coalesce(p_value, '')))),
    '[^a-z0-9]+',
    '',
    'g'
  );
$$;

revoke all on function public.normalize_merlin_character_name(text)
  from public, anon, authenticated;

create or replace function public.begin_merlin_ai_generation(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_room_status text;
  v_attempt_count integer;
  v_used_names jsonb;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  select status into v_room_status
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if v_room_status <> 'in_progress' then
    raise exception 'ROOM_NOT_RUNNING';
  end if;

  delete from public.merlin_ai_generation_attempts
  where room_id = p_room_id
    and attempted_at < now() - interval '1 day';

  select count(*) into v_attempt_count
  from public.merlin_ai_generation_attempts
  where room_id = p_room_id
    and attempted_at >= now() - interval '10 minutes';

  if v_attempt_count >= 12 then
    raise exception 'MERLIN_AI_RATE_LIMIT';
  end if;

  insert into public.merlin_ai_generation_attempts (room_id, host_user_id)
  values (p_room_id, v_user_id);

  select coalesce(jsonb_agg(name_value order by name_value), '[]'::jsonb)
  into v_used_names
  from (
    select distinct display_name as name_value
    from public.merlin_ai_card_names
    where room_id = p_room_id

    union

    select distinct public.normalize_merlin_character_name(b.character_name)
    from public.merlin_room_card_draws d
    join public.merlin_card_bank b on b.card_key = d.card_key
    where d.room_id = p_room_id
  ) used_names
  where char_length(name_value) > 0;

  return jsonb_build_object(
    'ok', true,
    'used_names', v_used_names,
    'generated_count', (
      select count(*) from public.merlin_ai_cards c where c.room_id = p_room_id
    )
  );
end;
$$;

create or replace function public.save_merlin_ai_generated_card(
  p_room_id uuid,
  p_player_id uuid,
  p_character_name text,
  p_category text,
  p_aliases text[],
  p_forbidden_words text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_room_status text;
  v_player record;
  v_name text;
  v_name_key text;
  v_card_id uuid;
  v_generated_count integer;
  v_names text[];
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  select status into v_room_status
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if v_room_status <> 'in_progress' then
    raise exception 'ROOM_NOT_RUNNING';
  end if;

  select p.id, p.nickname, p.team_id
  into v_player
  from public.room_players p
  where p.id = p_player_id
    and p.room_id = p_room_id
  for update;

  if not found then
    raise exception 'PLAYER_NOT_IN_ROOM';
  end if;

  if v_player.team_id is null then
    raise exception 'PLAYER_NOT_ASSIGNED_TO_TEAM';
  end if;

  if char_length(btrim(coalesce(p_character_name, ''))) not between 2 and 120
    or p_category is null
    or p_category not in ('real_person', 'fictional_character')
    or cardinality(coalesce(p_forbidden_words, array[]::text[])) <> 3
    or cardinality(coalesce(p_aliases, array[]::text[])) > 6 then
    raise exception 'INVALID_MERLIN_AI_CARD';
  end if;

  if exists (
    select 1
    from unnest(p_forbidden_words) word
    where char_length(btrim(coalesce(word, ''))) not between 2 and 60
  ) or (
    select count(distinct public.normalize_merlin_character_name(word))
    from unnest(p_forbidden_words) word
  ) <> 3 then
    raise exception 'INVALID_MERLIN_FORBIDDEN_WORDS';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_aliases, array[]::text[])) alias_name
    where char_length(btrim(coalesce(alias_name, ''))) not between 2 and 120
  ) then
    raise exception 'INVALID_MERLIN_ALIASES';
  end if;

  v_name := btrim(p_character_name);
  v_name_key := public.normalize_merlin_character_name(v_name);

  if char_length(v_name_key) < 2 then
    raise exception 'INVALID_MERLIN_CHARACTER_NAME';
  end if;

  v_names := array_append(coalesce(p_aliases, array[]::text[]), v_name);

  if exists (
    select 1
    from unnest(v_names) as candidate(value)
    group by public.normalize_merlin_character_name(value)
    having count(*) > 1
  ) then
    raise exception 'DUPLICATE_ALIAS_IN_MERLIN_CARD';
  end if;

  -- Reject both the primary name and any aliases already used in this room,
  -- including cards dealt by the legacy prototype bank.
  foreach v_name in array v_names loop
    v_name_key := public.normalize_merlin_character_name(v_name);

    if exists (
      select 1
      from public.merlin_ai_card_names n
      where n.room_id = p_room_id
        and n.normalized_name = v_name_key
    ) or exists (
      select 1
      from public.merlin_room_card_draws d
      join public.merlin_card_bank b on b.card_key = d.card_key
      where d.room_id = p_room_id
        and public.normalize_merlin_character_name(b.character_name) = v_name_key
    ) then
      raise exception 'MERLIN_DUPLICATE_CHARACTER';
    end if;
  end loop;

  insert into public.merlin_ai_cards (
    room_id, character_name, normalized_character_name, category,
    aliases, forbidden_words, assigned_player_id, generated_by
  )
  values (
    p_room_id, v_name, v_name_key, p_category,
    coalesce(p_aliases, array[]::text[]),
    p_forbidden_words, p_player_id, v_user_id
  )
  returning id into v_card_id;

  foreach v_name in array v_names loop
    v_name_key := public.normalize_merlin_character_name(v_name);
    if char_length(v_name_key) < 2 then
      raise exception 'INVALID_MERLIN_ALIAS';
    end if;

    if exists (
      select 1
      from public.merlin_ai_card_names n
      where n.room_id = p_room_id
        and n.normalized_name = v_name_key
    ) then
      raise exception 'MERLIN_DUPLICATE_CHARACTER';
    end if;

    insert into public.merlin_ai_card_names (
      room_id, normalized_name, display_name, card_id, is_alias
    )
    values (
      p_room_id, v_name_key, v_name, v_card_id,
      v_name_key <> public.normalize_merlin_character_name(p_character_name)
    );
  end loop;

  insert into public.private_player_state (
    player_id, private_kind, private_payload, updated_at
  )
  values (
    p_player_id,
    'merlin-monro-card',
    jsonb_build_object(
      'card_id', v_card_id,
      'character', p_character_name,
      'category', p_category,
      'forbidden_words', to_jsonb(p_forbidden_words),
      'generation', 'ai'
    ),
    now()
  )
  on conflict (player_id) do update
    set private_kind = excluded.private_kind,
        private_payload = excluded.private_payload,
        updated_at = now();

  select count(*) into v_generated_count
  from public.merlin_ai_cards c
  where c.room_id = p_room_id;

  insert into public.game_events (room_id, actor_player_id, event_type, public_payload)
  values (
    p_room_id,
    p_player_id,
    'merlin_ai_card_generated',
    jsonb_build_object(
      'recipient_player_id', p_player_id,
      'recipient_nickname', v_player.nickname,
      'generated_count', v_generated_count
    )
  );

  return jsonb_build_object(
    'ok', true,
    'card_id', v_card_id,
    'recipient_player_id', p_player_id,
    'recipient_nickname', v_player.nickname,
    'generated_count', v_generated_count
  );
exception
  when unique_violation then
    raise exception 'MERLIN_DUPLICATE_CHARACTER';
end;
$$;

revoke all on function public.begin_merlin_ai_generation(uuid)
  from public, anon;
revoke all on function public.save_merlin_ai_generated_card(uuid, uuid, text, text, text[], text[])
  from public, anon;
grant execute on function public.begin_merlin_ai_generation(uuid)
  to authenticated;
grant execute on function public.save_merlin_ai_generated_card(uuid, uuid, text, text, text[], text[])
  to authenticated;
