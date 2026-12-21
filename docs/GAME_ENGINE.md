# Generic competition engine

The first engine layer is intentionally competition-neutral. It models lifecycle mechanics but does not define the rules of Szpieg, Gra na P, Rewolwer or any other individual competition.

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
- `create_competition_run` checks the allow-list, current room and participant membership before creating a run;
- `transition_competition_run` serializes actions with a row lock and requires the expected revision;
- start/pause/resume/complete/abort/advance-turn actions are recorded in `game_events`;
- PostgreSQL timestamps are used for persisted timer transitions.

The SQL integration test uses a synthetic `test-only` definition inside a rolled-back transaction. It does not enable any real competition.

Still outstanding:
- Control Room does not yet expose the persisted run transitions;
- the Player and Studio screens do not yet render a running phase or per-turn instructions;
- no actual game-specific phase, rule validation or scoring has been implemented;
- score changes still use the generic host correction ledger, not competition-specific scoring.

The next engine step is to expose the persisted run API to Control Room and TV, then implement an individual competition only after its complete rules/version are verified.
