# Supabase database

Apply the SQL migrations in chronological order:

1. `migrations/20261221000100_room_lobby_foundation.sql` — rooms, membership roles, public lobby state, private player state, RLS and room RPCs.
2. `migrations/20261221000200_scoreboard.sql` — public team scores, score event log, host-only score corrections and reversible adjustments.
3. `migrations/20261221000300_player_room_management.sql` — host removal, voluntary leave and roster event history.
4. `migrations/20261221000400_room_event_journal.sql` — automatic event records for joins, team changes, configuration and room status.
5. `migrations/20261221000500_competition_run_persistence.sql` — verified-definition allow-list and persisted, revision-checked competition run transitions.
6. `migrations/20261221000600_active_run_player_departure.sql` — removes a departed player from active run turn orders without losing the timer.
7. `migrations/20261221000700_server_clock.sql` — exposes a read-only authenticated PostgreSQL clock for TV/player timer alignment.

The GitHub Actions database job applies all seven migrations to a clean PostgreSQL 17 service and runs `tests/room_lobby_smoke.sql`.

See [docs/SUPABASE_SETUP.md](../docs/SUPABASE_SETUP.md) for dashboard setup, environment variables, security boundaries and the current integration status.
