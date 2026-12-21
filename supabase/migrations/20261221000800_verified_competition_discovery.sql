-- Host-only discovery endpoint for definitions that passed the database verification gate.
-- The definitions table itself remains inaccessible to browser roles.
create or replace function public.list_launchable_competitions(p_room_id uuid)
returns table (
  key varchar(48),
  title varchar(96),
  rules_version varchar(32),
  implementation_key varchar(80),
  verification_reference text,
  verified_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not public.is_room_host(p_room_id) then
    raise exception 'HOST_ONLY';
  end if;

  return query
  select
    d.key,
    d.title,
    d.rules_version,
    d.implementation_key,
    d.verification_reference,
    d.verified_at
  from public.competition_definitions d
  where d.enabled = true
    and d.verified_at is not null
    and char_length(btrim(d.verification_reference)) > 0
    and char_length(btrim(d.rules_version)) > 0
    and char_length(btrim(d.implementation_key)) > 0
  order by d.title, d.key;
end;
$$;

revoke all on function public.list_launchable_competitions(uuid)
  from public, anon;
grant execute on function public.list_launchable_competitions(uuid)
  to authenticated;
