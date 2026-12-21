-- Shared server clock for TV, player and host countdown rendering.
-- This is a read-only timestamp RPC; state transitions remain authoritative in PostgreSQL.

create or replace function public.get_server_time()
returns timestamptz
language sql
volatile
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select clock_timestamp();
$$;

revoke all on function public.get_server_time() from public, anon;
grant execute on function public.get_server_time() to authenticated;
