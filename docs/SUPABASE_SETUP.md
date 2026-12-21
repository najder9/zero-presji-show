# Supabase setup — Zero Presji Show

The repository now contains the database migration and the browser/server client foundation. The live room flow is not connected to the lobby screen yet; that integration is the next implementation step.

## 1. Create a Supabase project

Create a project in the Supabase dashboard. Keep the project URL and publishable key available from the project's Connect/API settings.

## 2. Enable anonymous sign-ins

In Authentication settings, enable **Anonymous Sign-Ins**. A host and each phone use a lightweight anonymous Supabase identity so the database can authorize room membership without asking party guests to register.

An anonymous identity is tied to its browser/device session. Clearing site data or changing browser can lose that identity; account linking and recovery can be considered later.

## 3. Apply the migration

Run the SQL file below in the Supabase SQL Editor:

`supabase/migrations/20261221000100_room_lobby_foundation.sql`

Alternatively, use Supabase CLI after linking the project and pushing migrations.

The migration creates:
- private room records with a hashed join PIN and host identity;
- a separate public room state table for TV/player lobby updates;
- public team and player roster records;
- a private membership table connecting Supabase users to a room and player;
- private player state for roles, secret words and hidden prompts;
- public event history for safe, non-secret events;
- guarded RPC functions for room creation, joining, team assignment, configuration, status transitions, leaving, private state and public events.

## 4. Configure the local app

Copy `.env.example` to `.env.local` and fill in:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Then run:

```bash
npm install
npm run dev
```

Do not put a Supabase service-role key or any secret key in a `NEXT_PUBLIC_*` variable or in the browser. The app only needs the publishable key; authorization is enforced by Supabase Auth, RLS and security-definer RPCs.

## Security model

- The `rooms` table stores the PIN hash and is not readable by browser clients.
- The PIN is generated as an eight-character uppercase hexadecimal code. Only the room creator receives the plain code from `create_room`; only its SHA-256 hash is stored.
- Public lobby state is stored separately in `room_public_state`, without the PIN hash or host user ID.
- `room_memberships` is private and is not directly readable by clients.
- The public player roster contains only player ID, nickname, team assignment and join time. It does not expose Supabase user IDs.
- A player can read only their own row in `private_player_state`; the room host can read private state for the room. Keep hidden game content out of `game_events.public_payload`.
- Direct browser writes are revoked. Mutations go through authenticated RPCs that verify host/player permissions.
- The join RPC has a basic per-anonymous-user failed-attempt limit (8 failures in 10 minutes). This is not a substitute for IP/device rate limiting at the edge; add that before exposing room creation/joining to the public internet.

## Room lifecycle

The database supports `lobby`, `in_progress`, `paused` and `finished` states. A host can start only with at least two players and all players assigned to teams. A finished room cannot be restarted using the same lifecycle.

## What is not done yet

- No Supabase project has been provisioned for this repository.
- No production credentials are stored in GitHub.
- The migration has not yet been applied to a live Supabase database.
- The UI still uses local React state; next step is to connect create/join/roster/realtime to these RPCs and public tables.
- QR generation, room recovery UI, edge rate limiting, deployment and device testing remain outstanding.
