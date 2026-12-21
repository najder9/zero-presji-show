-- Keep active competition turn orders valid when a room player leaves or is removed.
-- The current timer continues; only turn order/index and run revision are adjusted.

create or replace function public.remove_departed_player_from_active_runs()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  v_run public.competition_runs%rowtype;
  v_position integer;
  v_new_order uuid[];
  v_new_index integer;
begin
  for v_run in
    select *
    from public.competition_runs r
    where r.room_id = old.room_id
      and r.status in ('ready', 'running', 'paused')
      and old.id = any(r.turn_order)
    for update
  loop
    v_position := array_position(v_run.turn_order, old.id);
    v_new_order := array_remove(v_run.turn_order, old.id);

    if cardinality(v_new_order) = 0 or v_run.active_turn_index is null then
      v_new_index := null;
    elsif v_position <= v_run.active_turn_index + 1 then
      v_new_index := greatest(
        0,
        least(v_run.active_turn_index - 1, cardinality(v_new_order) - 1)
      );
    else
      v_new_index := greatest(
        0,
        least(v_run.active_turn_index, cardinality(v_new_order) - 1)
      );
    end if;

    update public.competition_runs
    set turn_order = v_new_order,
        active_turn_index = v_new_index,
        revision = revision + 1,
        updated_at = clock_timestamp()
    where id = v_run.id;

    insert into public.game_events (
      room_id, run_id, event_type, public_payload
    )
    values (
      v_run.room_id,
      v_run.id,
      'run_turn_order_adjusted',
      jsonb_build_object(
        'removed_player_id', old.id,
        'removed_nickname', old.nickname,
        'turn_order', to_jsonb(v_new_order),
        'active_turn_index', v_new_index,
        'revision', v_run.revision + 1,
        'timer_preserved', true
      )
    );
  end loop;

  return old;
end;
$$;

revoke all on function public.remove_departed_player_from_active_runs()
  from public, anon, authenticated;

create trigger room_players_remove_from_active_turn_orders
  before delete on public.room_players
  for each row
  execute function public.remove_departed_player_from_active_runs();
