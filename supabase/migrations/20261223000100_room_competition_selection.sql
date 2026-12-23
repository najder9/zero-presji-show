-- Persist the host's competition selection for each show session.
alter table public.rooms add column if not exists enabled_competitions text[] not null default array['merlin-monroe','szpieg','bomba','gra-na-p','rewolwer','ciche-tam','gra-nerda','usta-usta']::text[];
alter table public.room_public_state add column if not exists enabled_competitions text[] not null default array['merlin-monroe','szpieg','bomba','gra-na-p','rewolwer','ciche-tam','gra-nerda','usta-usta']::text[];
update public.room_public_state s set enabled_competitions = r.enabled_competitions from public.rooms r where r.id = s.room_id;

create or replace function public.set_room_competitions(p_room_id uuid, p_competitions text[])
returns text[] language plpgsql security definer set search_path = public, pg_temp set row_security = off as $$
declare
  v_allowed constant text[] := array['merlin-monroe','szpieg','bomba','gra-na-p','rewolwer','ciche-tam','gra-nerda','usta-usta']::text[];
  v_selected text[];
  v_status text;
begin
  if not public.is_room_host(p_room_id) then raise exception 'HOST_ONLY'; end if;
  if p_competitions is null or cardinality(p_competitions) < 1 or cardinality(p_competitions) > cardinality(v_allowed)
    or not (p_competitions <@ v_allowed)
    or cardinality(array(select distinct unnest(p_competitions))) <> cardinality(p_competitions) then
    raise exception 'INVALID_COMPETITION_SELECTION';
  end if;
  select status into v_status from public.rooms where id = p_room_id for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_status <> 'lobby' then raise exception 'ROOM_ALREADY_STARTED'; end if;
  v_selected := array(select item from unnest(v_allowed) with ordinality as allowed(item, position) where item = any(p_competitions) order by position);
  update public.rooms set enabled_competitions = v_selected, updated_at = now() where id = p_room_id;
  update public.room_public_state set enabled_competitions = v_selected where room_id = p_room_id;
  return v_selected;
end;
$$;
revoke all on function public.set_room_competitions(uuid, text[]) from public, anon;
grant execute on function public.set_room_competitions(uuid, text[]) to authenticated;
