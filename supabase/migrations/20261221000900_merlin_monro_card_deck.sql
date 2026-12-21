-- Merlin, Monro: private randomized card bank and room-scoped no-repeat cycles.
-- This adds the card-dealing primitive only. It does NOT verify or enable the full competition rules.

create table public.merlin_card_bank (
  card_key varchar(64) primary key,
  character_name varchar(96) not null,
  category varchar(32) not null check (category in ('real_person', 'fictional_character')),
  forbidden_words text[] not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (character_name),
  check (char_length(btrim(card_key)) > 0),
  check (char_length(btrim(character_name)) > 0),
  check (cardinality(forbidden_words) = 3),
  check (
    array_position(forbidden_words, '') is null
    and array_position(forbidden_words, null) is null
  )
);

alter table public.merlin_card_bank enable row level security;
revoke all on public.merlin_card_bank from public, anon, authenticated;

insert into public.merlin_card_bank (card_key, character_name, category, forbidden_words)
values
  ('albert-einstein', 'Albert Einstein', 'real_person', array['fizyk', 'względność', 'E=mc²']),
  ('maria-sklodowska-curie', 'Maria Skłodowska-Curie', 'real_person', array['Nobel', 'rad', 'Warszawa']),
  ('mik o laj-kopernik', 'Mikołaj Kopernik', 'real_person', array['astronom', 'heliocentryzm', 'Toruń']),
  ('freddie-mercury', 'Freddie Mercury', 'real_person', array['Queen', 'wokalista', 'Bohemian Rhapsody']),
  ('michael-jackson', 'Michael Jackson', 'real_person', array['moonwalk', 'Thriller', 'Jackson 5']),
  ('pablo-picasso', 'Pablo Picasso', 'real_person', array['malarz', 'kubizm', 'Guernica']),
  ('frida-kahlo', 'Frida Kahlo', 'real_person', array['Meksyk', 'autoportret', 'Diego Rivera']),
  ('robert-lewandowski', 'Robert Lewandowski', 'real_person', array['piłkarz', 'Barcelona', 'napastnik']),
  ('mariusz-pudzianowski', 'Mariusz Pudzianowski', 'real_person', array['strongman', 'siłacz', 'KSW']),
  ('snoop-dogg', 'Snoop Dogg', 'real_person', array['raper', 'hip-hop', 'dog']),
  ('marilyn-monroe', 'Marilyn Monroe', 'real_person', array['aktorka', 'Hollywood', 'blondynka']),
  ('charlie-chaplin', 'Charlie Chaplin', 'real_person', array['melonik', 'kino nieme', 'wąsik']),
  ('elvis-presley', 'Elvis Presley', 'real_person', array['rock and roll', 'Graceland', 'król']),
  ('nikola-tesla', 'Nikola Tesla', 'real_person', array['prąd przemienny', 'cewka', 'wynalazca']),
  ('leonardo-da-vinci', 'Leonardo da Vinci', 'real_person', array['Mona Lisa', 'renesans', 'malarz']),
  ('krzysztof-krawczyk', 'Krzysztof Krawczyk', 'real_person', array['Parostatek', 'Trubadurzy', 'piosenkarz']),
  ('robert-maklowicz', 'Robert Makłowicz', 'real_person', array['kuchnia', 'podróże', 'kulinaria']),
  ('david-beckham', 'David Beckham', 'real_person', array['piłkarz', 'Manchester United', 'fryzura']),
  ('cristiano-ronaldo', 'Cristiano Ronaldo', 'real_person', array['CR7', 'Portugalia', 'Real Madryt']),
  ('pablo-escobar', 'Pablo Escobar', 'real_person', array['kartel', 'Medellín', 'narkotyki']),
  ('harry-potter', 'Harry Potter', 'fictional_character', array['czarodziej', 'Hogwart', 'blizna']),
  ('legolas', 'Legolas', 'fictional_character', array['elf', 'łuk', 'Tolkien']),
  ('severus-snape', 'Severus Snape', 'fictional_character', array['eliksiry', 'Hogwart', 'Voldemort']),
  ('profesor-kleks', 'Profesor Kleks', 'fictional_character', array['Akademia', 'piegi', 'Brzechwa']),
  ('shrek', 'Shrek', 'fictional_character', array['ogr', 'bagno', 'Fiona']),
  ('yoda', 'Yoda', 'fictional_character', array['Jedi', 'miecz świetlny', 'Gwiezdne Wojny']),
  ('darth-vader', 'Darth Vader', 'fictional_character', array['Luke', 'Sith', 'czarny hełm']),
  ('smok-wawelski', 'Smok Wawelski', 'fictional_character', array['Kraków', 'owca', 'ogień']),
  ('scooby-doo', 'Scooby-Doo', 'fictional_character', array['pies', 'Scooby Snacks', 'Kudłaty']),
  ('spongebob', 'SpongeBob Kanciastoporty', 'fictional_character', array['gąbka', 'Bikini Dolne', 'Patryk']),
  ('kermit', 'Kermit', 'fictional_character', array['żaba', 'Muppety', 'Miss Piggy']),
  ('sherlock-holmes', 'Sherlock Holmes', 'fictional_character', array['Watson', 'Baker Street', 'detektyw']),
  ('james-bond', 'James Bond', 'fictional_character', array['007', 'MI6', 'martini']),
  ('indiana-jones', 'Indiana Jones', 'fictional_character', array['archeolog', 'bat', 'kapelusz']),
  ('neo', 'Neo', 'fictional_character', array['Matrix', 'pigułka', 'Keanu Reeves']),
  ('walter-white', 'Walter White', 'fictional_character', array['Heisenberg', 'Breaking Bad', 'chemik']),
  ('daenerys-targaryen', 'Daenerys Targaryen', 'fictional_character', array['smoki', 'Khaleesi', 'Gra o Tron']),
  ('frodo-baggins', 'Frodo Baggins', 'fictional_character', array['pierścień', 'hobbit', 'Mordor']),
  ('wednesday-addams', 'Wednesday Addams', 'fictional_character', array['Addamsowie', 'Nevermore', 'warkocze']),
  ('homer-simpson', 'Homer Simpson', 'fictional_character', array['Springfield', 'kanapa', 'Bart']),
  ('mario', 'Mario', 'fictional_character', array['Nintendo', 'Luigi', 'hydraulik']),
  ('pikachu', 'Pikachu', 'fictional_character', array['Pokemon', 'elektryczny', 'żółty']),
  ('geralt-z-rivii', 'Geralt z Rivii', 'fictional_character', array['wiedźmin', 'dwa miecze', 'Ciri']),
  ('kubus-puchatek', 'Kubuś Puchatek', 'fictional_character', array['miód', 'Stumilowy Las', 'Krzys']),
  ('reksio', 'Reksio', 'fictional_character', array['pies', 'kreskówka', 'podwórko']),
  ('kaczor-donald', 'Kaczor Donald', 'fictional_character', array['kaczka', 'Disney', 'Daisy']),
  ('pszczolka-maja', 'Pszczółka Maja', 'fictional_character', array['pszczoła', 'Gucio', 'łąka']),
  ('batman', 'Batman', 'fictional_character', array['Gotham', 'Bruce Wayne', 'bat-sygnał']),
  ('joker', 'Joker', 'fictional_character', array['Gotham', 'klaun', 'Batman']),
  ('spider-man', 'Spider-Man', 'fictional_character', array['pajęczyna', 'Peter Parker', 'Nowy Jork']),
  ('wonder-woman', 'Wonder Woman', 'fictional_character', array['Amazonka', 'lasso', 'Diana Prince']),
  ('elsa', 'Elsa', 'fictional_character', array['Kraina Lodu', 'Anna', 'Let it Go']),
  ('jack-sparrow', 'Jack Sparrow', 'fictional_character', array['pirat', 'Karaiby', 'rum']),
  ('rocky-balboa', 'Rocky Balboa', 'fictional_character', array['bokser', 'Sylvester Stallone', 'Apollo Creed']),
  ('rambo', 'John Rambo', 'fictional_character', array['Stallone', 'Wietnam', 'nóż']),
  ('popeye', 'Popeye', 'fictional_character', array['szpinak', 'marynarz', 'Olivia']),
  ('krol-julian', 'Król Julian', 'fictional_character', array['lemur', 'Madagaskar', 'taniec']),
  ('gollum', 'Gollum', 'fictional_character', array['Smeagol', 'pierścień', 'mój skarb']),
  ('krecik', 'Krecik', 'fictional_character', array['kopiec', 'czeska bajka', 'spodnie'])
on conflict (card_key) do nothing;

create table public.merlin_room_card_draws (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  card_key varchar(64) not null references public.merlin_card_bank(card_key),
  cycle_number integer not null check (cycle_number > 0),
  recipient_player_id uuid not null references public.room_players(id) on delete cascade,
  drawn_at timestamptz not null default now(),
  unique (room_id, cycle_number, card_key)
);

create index merlin_room_draws_lookup
  on public.merlin_room_card_draws (room_id, cycle_number, drawn_at);

alter table public.merlin_room_card_draws enable row level security;
revoke all on public.merlin_room_card_draws from public, anon, authenticated;

create or replace function public.deal_merlin_card(
  p_room_id uuid,
  p_player_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_room_status text;
  v_player record;
  v_card public.merlin_card_bank%rowtype;
  v_cycle integer;
  v_total integer;
  v_used integer;
  v_remaining integer;
  v_draw_number bigint;
begin
  if auth.uid() is null then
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

  select count(*) into v_total
  from public.merlin_card_bank
  where enabled = true;

  if v_total = 0 then
    raise exception 'MERLIN_CARD_BANK_EMPTY';
  end if;

  select coalesce(max(d.cycle_number), 1)
  into v_cycle
  from public.merlin_room_card_draws d
  where d.room_id = p_room_id;

  select count(*) into v_used
  from public.merlin_room_card_draws d
  join public.merlin_card_bank b on b.card_key = d.card_key
  where d.room_id = p_room_id
    and d.cycle_number = v_cycle
    and b.enabled = true;

  if v_used >= v_total then
    v_cycle := v_cycle + 1;
    v_used := 0;
  end if;

  select b.* into v_card
  from public.merlin_card_bank b
  where b.enabled = true
    and not exists (
      select 1
      from public.merlin_room_card_draws d
      where d.room_id = p_room_id
        and d.cycle_number = v_cycle
        and d.card_key = b.card_key
    )
  order by random()
  limit 1;

  if not found then
    raise exception 'MERLIN_CARD_DRAW_FAILED';
  end if;

  insert into public.merlin_room_card_draws (
    room_id, card_key, cycle_number, recipient_player_id
  )
  values (
    p_room_id, v_card.card_key, v_cycle, p_player_id
  )
  returning id into v_draw_number;

  insert into public.private_player_state (
    player_id, private_kind, private_payload, updated_at
  )
  values (
    p_player_id,
    'merlin-monro-card',
    jsonb_build_object(
      'character', v_card.character_name,
      'category', v_card.category,
      'forbidden_words', to_jsonb(v_card.forbidden_words),
      'cycle_number', v_cycle
    ),
    now()
  )
  on conflict (player_id) do update
    set private_kind = excluded.private_kind,
        private_payload = excluded.private_payload,
        updated_at = now();

  select count(*) into v_remaining
  from public.merlin_card_bank b
  where b.enabled = true
    and not exists (
      select 1
      from public.merlin_room_card_draws d
      where d.room_id = p_room_id
        and d.cycle_number = v_cycle
        and d.card_key = b.card_key
    );

  insert into public.game_events (room_id, actor_player_id, event_type, public_payload)
  values (
    p_room_id,
    p_player_id,
    'merlin_card_dealt',
    jsonb_build_object(
      'recipient_player_id', p_player_id,
      'recipient_nickname', v_player.nickname,
      'cycle_number', v_cycle,
      'cards_remaining', v_remaining,
      'draw_number', v_draw_number
    )
  );

  return jsonb_build_object(
    'ok', true,
    'recipient_player_id', p_player_id,
    'recipient_nickname', v_player.nickname,
    'cycle_number', v_cycle,
    'cards_remaining', v_remaining,
    'total_cards', v_total
  );
end;
$$;

revoke all on function public.deal_merlin_card(uuid, uuid)
  from public, anon;
grant execute on function public.deal_merlin_card(uuid, uuid)
  to authenticated;

alter table public.merlin_room_card_draws replica identity full;
