# Supabase setup — Zero Presji Show

The repository contains a working client integration for the first room lifecycle, a database migration and a PostgreSQL smoke test. The app can create a room, let guests join with a PIN, show the live roster on the host/TV screens and display each player's own private state.

**Important:** this repository does not yet have a live Supabase project attached. The migration must be applied to your own project before the online flow can be used.

## 1. Create a Supabase project

Create a project in the Supabase dashboard. Keep the project URL and publishable key available from the project's Connect/API settings.

## 2. Enable anonymous sign-ins

In Authentication settings, enable **Anonymous Sign-Ins**. A host, each phone and a separate TV browser use lightweight Supabase anonymous identities so party guests do not need to register.

An anonymous identity is tied to its browser/device session. Clearing site data or changing browser can lose that identity. The join RPC supports reconnecting the same anonymous identity, but a full device/session recovery flow is still outstanding.

## 3. Apply the migration

Run all 25 SQL files in chronological order in the Supabase SQL Editor:

1. `supabase/migrations/20261221000100_room_lobby_foundation.sql`
2. `supabase/migrations/20261221000200_scoreboard.sql`
3. `supabase/migrations/20261221000300_player_room_management.sql`
4. `supabase/migrations/20261221000400_room_event_journal.sql`
5. `supabase/migrations/20261221000500_competition_run_persistence.sql`
6. `supabase/migrations/20261221000600_active_run_player_departure.sql`
7. `supabase/migrations/20261221000700_server_clock.sql`
8. `supabase/migrations/20261221000800_verified_competition_discovery.sql`
9. `supabase/migrations/20261221000900_merlin_monro_card_deck.sql`
10. `supabase/migrations/20261221001000_merlin_ai_generated_cards.sql`
11. `supabase/migrations/20261221001100_merlin_monro_turn_flow.sql`
12. `supabase/migrations/20261223000100_room_competition_selection.sql`
13. `supabase/migrations/20261223000200_fix_bomba_competition_key.sql`
14. `supabase/migrations/20261223000300_usta_usta_round_persistence.sql`
15. `supabase/migrations/20261223000400_revolver_round_persistence.sql`
16. `supabase/migrations/20261223000500_nerd_clock_persistence.sql`
17. `supabase/migrations/20261223000600_bomba_round_persistence.sql`
18. `supabase/migrations/20261223000700_bomba_pair_assignments.sql`
19. `supabase/migrations/20261223000800_gra_na_p_round_persistence.sql`
20. `supabase/migrations/20261224000100_cicho_tam_round_persistence.sql`
21. `supabase/migrations/20261224000200_szpieg_round_persistence.sql`
22. `supabase/migrations/20261224000300_szpieg_activity_flow.sql`
23. `supabase/migrations/20261225000100_szpieg_team_resolution.sql`
24. `supabase/migrations/20261225000200_bomba_team_clocks_and_rotation.sql`
25. `supabase/migrations/20261225000300_szpieg_minimum_five_questions.sql`

Alternatively, use Supabase CLI after linking the project and pushing migrations.

The migration creates:
- private room records with hashed join PIN and TV studio key;
- a separate public room state table for TV/player lobby updates;
- public team and player roster records;
- a private membership table connecting Supabase users to a room and role;
- private player state for roles, secret words and hidden prompts;
- public event history for safe, non-secret events, populated automatically for player joins, team assignment, room status and configuration changes;
- a public team scoreboard with host-only point adjustments and reversible correction events;
- guarded RPC functions for room creation, joining, Studio authorization, team assignment/randomization, configuration, status transitions, host removal, voluntary leave, private state, public events, score correction and persisted competition run transitions;
- a private allow-list of verified competition definitions; it starts empty and can be populated only through reviewed database migrations;
- a host-only discovery RPC used by Control Room to show enabled definitions without exposing the private table;
- a private fallback Merlin, Monro card bank and legacy draw history;
- private AI-generated cards, a room-scoped primary-name/alias registry and host-only RPCs for generation context and atomic card delivery. Repeated names and aliases are blocked for the rest of the room session;
- server-authoritative Merlin turns with describer/guesser from the same team, a persistent 60-second default timer, revision-checked start/pause/resume/end, atomic card adjudication and event-backed provisional scoring. Active turns are aborted safely if either participant leaves;
- Bomba finale rounds with independent team clocks (60 seconds plus each team's frozen score), automatic prompt selection without repeats during the round, server-side describer rotation and a winner determined by the team whose clock remains when the other reaches zero;
- private Szpieg role/location dealing, host-led question/answer journal, configurable suspect-identification threshold (minimum five questions), server-side resolution of both guess types, atomic +5 team scoring, and post-resolution reveal on Studio TV.

The CI workflow applies all 25 migrations to a clean PostgreSQL 17 database and runs a smoke test for room creation/joining, host controls, player reconnects, active turn-order repair after player removal, the authenticated server clock, privacy separation between host/player/Studio TV, both Szpieg loss paths including the five-question gate and five-point team award, and Bomba's independent per-team clocks, frozen score snapshots, bomb handoff and private describer prompt.

## 4. Configure the local app

Copy `.env.example` to `.env.local` and fill in:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
OPENAI_API_KEY=YOUR_SERVER_SIDE_OPENAI_API_KEY
OPENAI_MODEL=gpt-6.3-astra
```

Then run:

```bash
npm install
npm run dev
```

Do not put a Supabase service-role key, OpenAI key or any secret key in a `NEXT_PUBLIC_*` variable or in the browser. `OPENAI_API_KEY` is read only by the Node.js API route. The app only needs the Supabase publishable key; authorization is enforced by Supabase Auth, RLS and security-definer RPCs.

## 5. First session flow

1. Open `/` and configure the participant capacity (default 8, range 2–32), number of teams, host mode and optional Pan Presja persona.
2. Select **Stwórz pokój online**. The browser signs in anonymously and creates the room.
3. The host is redirected to `/control-room/[roomId]`. The join PIN is shown once to the room creator and is kept in that browser tab's session storage.
4. The Control Room displays a QR code and shareable join link. Guests open `/join` or scan the QR code, enter a nickname and join.
5. The host assigns players to teams manually or uses **Losuj drużyny** for a balanced random split. The roster updates through Supabase Realtime. The host can remove a participant; players can leave on their own. Both actions are recorded in event history.
6. Open the separate **Studio TV** link on the television browser. It contains a one-time Studio access key in the URL fragment. The TV exchanges this key for a restricted `studio` membership, then reads only the public room state and roster.
7. Players are redirected to `/player/[roomId]`. This screen reads their own private state only when a host assigns a role or prompt.
8. The Control Room provides a generic scoreboard. Point adjustments require a reason and are added to the event history. The host can reverse an earlier adjustment without deleting the original event.
9. Once a verified run exists, the Control Room exposes start/pause/resume/next-turn/complete/abort controls. TV and Player display the run phase, active participant and countdown. The clients estimate clock offset against PostgreSQL so TV and phones use a shared clock; PostgreSQL validates every transition against the current revision. No real competition definition is enabled yet, so the first real run still requires source verification and a reviewed definition migration.

The Studio link is a bearer credential: share it only with the intended TV. The PIN is a separate credential and only permits joining while the room is in the lobby.

## Security model

- The `rooms` table stores PIN and Studio key hashes and is not readable by browser clients.
- The PIN is an eight-character uppercase hexadecimal code. Only the creator receives the plain code from `create_room`; only its SHA-256 hash is stored.
- The Studio access key is generated independently and is not the join PIN. Its hash is stored in the database; the plain key is returned only at room creation.
- Public lobby state is stored separately in `room_public_state`, without PIN hash, Studio key hash or host user ID.
- `room_memberships` is private and is not directly readable by clients.
- The public player roster contains only player ID, nickname, team assignment and join time. It does not expose Supabase user IDs.
- The TV uses a restricted `studio` membership. It can read public room data and the scoreboard but cannot read `private_player_state`.
- Score changes are host-only. Each adjustment and reversal is stored as a public `score_adjusted` event with a reason; the current total is kept in `game_scores`.
- Competition definitions are held in a private allow-list. Browser clients cannot read the table directly; the host-only discovery RPC returns only enabled entries with non-empty verification metadata. A host cannot create a run unless the key is enabled and has a verified rules version, implementation key and source reference.
- Legacy Merlin cards and draw history are private. The current Control Room action calls a server-only OpenAI Responses API route with Structured Outputs, then persists the result through a host-only RPC. The database stores normalized primary names and aliases, permanently blocks repeats in that room, and places the character/three taboo words only in the selected player's private state. Public events record the recipient/count, never the answer or taboo words. The generation RPC rate-limits a room to 12 requests per 10 minutes. A Merlin turn stores the role names as snapshots; if a participant leaves mid-turn, the turn is aborted and its history is retained.
- Run transitions are host-only and use an expected revision to reject stale/concurrent commands. Timer timestamps are measured by PostgreSQL after the run row lock is acquired.
- A player can read only their own row in `private_player_state`; the room host can read private state for the room. Keep hidden game content out of `game_events.public_payload`.
- Direct browser writes are revoked. Mutations go through authenticated RPCs that verify host/player permissions.
- Host removal and voluntary leave update room membership/roster atomically and add a public event; private player state is removed with the player's record.
- The join RPC has a basic per-anonymous-user failed-attempt limit (8 failures in 10 minutes). This is not a substitute for IP/device rate limiting at the edge; add that before exposing room creation/joining to the public internet.

## Room lifecycle

The database supports `lobby`, `in_progress`, `paused` and `finished` states. A host can start only with at least two players and all players assigned to teams. Existing players can reconnect after a start/pause, but new players can join only while the room remains in the lobby. A finished room cannot be restarted using the same lifecycle.

## Current implementation boundary

Implemented in this milestone:
- lobby setup with configurable max player count and team count;
- online room creation and anonymous participant joining;
- join PIN, QR code and invite link;
- separate Control Room, Studio TV and Player screens;
- live public roster/team/status updates;
- host team assignment and room start/pause/resume/end;
- private player-state storage/read permissions;
- a restricted TV role that cannot read private player data.

Still outstanding:
- no Supabase project has been provisioned for this repository and no live migration has been applied;
- no production credentials are stored in GitHub; `OPENAI_API_KEY` must be configured in the app host's server environment;
- device/session recovery UX and host room recovery after browser storage is cleared;
- edge/IP rate limiting, deployment and real-device/Wi-Fi testing;
- dedicated authoritative game flows for the remaining competitions, broader competition-specific scoring, correction/undo UI and verified competition content; Bomba's new clock and rotation migration is present but still requires CI and full UI verification;
- Pan Presja commentary/TTS and full TV animations;
- Merlin, Monro now has an AI-generated private card pipeline and a server-authoritative prototype turn flow. Exact scoring, foul/skip penalties, team rotation and final round structure remain provisional until source video verification; the game remains blocked in the verified competition catalogue.
- Szpieg's dedicated round flow and team scoring are implemented, but online use still requires applying the migrations and configuring Supabase.

Do not treat the first online lobby as proof that every competition has been implemented. Szpieg is the first competition with a dedicated authoritative round-resolution flow; the other competitions remain subject to their own rule verification and implementation.
