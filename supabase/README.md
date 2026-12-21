# Supabase database

Apply the SQL migrations in chronological order:

1. `migrations/20261221000100_room_lobby_foundation.sql` — rooms, membership roles, public lobby state, private player state, RLS and room RPCs.
2. `migrations/20261221000200_scoreboard.sql` — public team scores, score event log, host-only score corrections and reversible adjustments.
3. `migrations/20261221000300_player_room_management.sql` — host removal, voluntary leave and roster event history.

The GitHub Actions database job applies both migrations to a clean PostgreSQL 17 service and runs `tests/room_lobby_smoke.sql`.

See [docs/SUPABASE_SETUP.md](../docs/SUPABASE_SETUP.md) for dashboard setup, environment variables, security boundaries and the current integration status.
