# Generic competition engine

The generic competition-run layer remains competition-neutral and models lifecycle mechanics only. Approved competitions can add dedicated, server-authoritative rule modules alongside it; Szpieg is the first competition with a dedicated round resolver and team-scoring flow.

## State model

A competition run stores:
- competition key, rules version and implementation key;
- phase key and display label;
- status: `ready`, `running`, `paused`, `completed` or `aborted`;
- round number, turn order and active turn;
- optional timer duration, remaining time and start timestamp;
- monotonically increasing in-memory revision and timestamps.

## Transitions

The pure functions in `transitions.ts` return both the next state and an auditable event:
- `startRun`
- `pauseRun`
- `resumeRun`
- `completeRun`
- `abortRun`
- `advanceTurn`

They receive timestamps explicitly. They do not call `Date.now()`, schedule timers or use browser state. This keeps them deterministic and makes it possible to move the authoritative transition call to the server later.

Timer behavior:
- Starting records the timer start timestamp.
- Pausing calculates and preserves remaining milliseconds.
- Resuming starts from the preserved remaining duration.
- Pausing after expiration is rejected; the caller must complete the run.
- Completing or aborting clears the active timer timestamp.

Turn behavior:
- The supplied turn order is copied and must not contain duplicate or empty player IDs.
- Advancing moves to the next participant.
- Wrapping to the first participant increments the round number.
- A run without a configured turn order cannot advance turns.

## Competition safety gate

`createCompetitionRun` accepts a `CompetitionCatalogItem` only if `canLaunchCompetition` returns true. That requires:
- `researchStatus === "verified"`;
- a non-empty rules version;
- a non-empty implementation key.

All current real competition catalog entries remain blocked because their source research is partial or outstanding. The verified definition in unit tests is a synthetic fixture only; it is not a real game and does not make any catalog entry launchable.

## Current boundary

The domain layer is now paired with a PostgreSQL persistence layer:
- `competition_runs` stores the run snapshot, rules/implementation version, phase, turns, timer and revision;
- `competition_definitions` is a private allow-list of enabled, verified definitions. It is empty for real competitions;
- `list_launchable_competitions` is a host-only RPC; the Control Room uses it to show only enabled entries with non-empty verification metadata, without direct table access;
- the Merlin, Monro card pipeline uses the server-side OpenAI Responses API with Structured Outputs; PostgreSQL stores normalized primary names and aliases per room, rejects repeats across the full session, rate-limits generation and writes the answer/three taboo words only to the selected describer's private player state;
- `merlin_turns` stores a server-authoritative pair from one team, a shared 60-second default timer snapshot and revision; host transitions are row-locked and card adjudication plus score update happen atomically;
- `correct` currently awards +1, while `foul` and `skip` subtract 1 as a provisional implementation; every score and card-resolution event is idempotency-protected by the turn revision;
- active Merlin turns are safely aborted on player departure while preserving the original participant name snapshots and public event history;
- `create_competition_run` checks the allow-list, current room and participant membership before creating a run;
- `transition_competition_run` serializes actions with a row lock and requires the expected revision;
- start/pause/resume/complete/abort/advance-turn actions are recorded in `game_events`;
- PostgreSQL timestamps are used for persisted timer transitions.

The SQL integration test uses a synthetic `test-only` definition inside a rolled-back transaction. It does not enable any real competition.

The persisted run API is now exposed in the Control Room and reflected on both Player and Studio screens:
- the host can start, pause, resume, advance a turn, complete or abort an active run;
- stale commands are rejected by expected-revision checks and the Control Room refreshes on conflict;
- TV and Player show the run phase, current player and a countdown derived from the database timer snapshot;
- the countdown is a display clock; clients estimate clock offset against an authenticated PostgreSQL timestamp RPC and PostgreSQL remains authoritative for accepted transitions;
- removing or losing a participant automatically removes that player from active run turn orders, adjusts the active index and increments the run revision without resetting the timer.

Current competition-specific implementation:

- Bomba has a dedicated server-authoritative finale flow. Each team's own frozen score determines its clock (60 seconds plus that team's points, with a 60-second floor). PostgreSQL pauses the previous team's clock and starts the other team's saved clock on a correct handoff; the active team loses when its clock expires, and PostgreSQL marks the room finished in the same transaction.
- Bomba prompts are drawn from a built-in two-word prompt bank and stored in a private used-prompt array so a prompt cannot repeat within the finale. Only the active describer receives the secret prompt. Each team's configured first describer takes its first turn; on later visits, PostgreSQL advances that team's describer cyclically through the roster. Studio receives only public team, describer, clock and winner data.
- The Bomba setup uses a random starting-team tie-break only when both team clocks are equal. The host resolves whether the active team guessed correctly; a wrong attempt leaves the prompt and active clock in place.

- Szpieg now has a dedicated server-side round resolver. It validates the spy's location guess or a team's identification, enforces the configurable minimum of five host questions before identification, ends the round atomically, awards exactly 5 points to the winning team, and publishes the reveal only after resolution.
- The Control Room exposes question/answer logging, spy-guess and suspect-identification actions, and a per-round identification threshold. The Studio reveals the spy, location and winning team after resolution; player private cards are cleared.

Still outstanding:
- no real competition definition is enabled in the generic competition allow-list, so the generic run launcher still cannot create a real run;
- Control Room now displays the host-only database allow-list, but does not yet offer a launch/setup flow for individual games;
- Merlin, Monro now has an operational prototype turn, timer and answer-adjudication flow with provisional +1/−1 scoring; exact rules and scoring still need source-video verification;
- score changes still use the generic host correction ledger, not competition-specific scoring.

The next engine step is to verify the first competition against original recordings, register its versioned definition and only then add its dedicated setup/phase/role/score logic.
