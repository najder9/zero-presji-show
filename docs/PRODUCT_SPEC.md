# Zero Presji Show — product requirements

**Spec version:** 0.2  
**Project baseline:** 23 December 2026

## Product goal

Build a digital, party-friendly version of the real Zero Presji Show. The TV is the main stage screen, participants use their phones as controllers, and the host can be a person or the original digital character Pan Presja.

This must remain an adaptation of the recognizable show format, not a generic collection of mini-games. Competition rules must preserve the real format; digital simplifications must be explicitly labelled.

## Experiences

- **Studio (TV):** public show state, teams, score, instructions, timers, transitions and host messages.
- **Player (phone):** join by QR/PIN, choose a nickname, receive private roles/prompts, submit responses and confirmations.
- **Control Room:** configure a session, manage players/teams, choose competitions, start/pause/finish a competition, correct scores and handle exceptions.
- **Pan Presja:** original Polish-speaking male host persona. Agreed styles: Showman, Sarkasta, Gentleman and Bez litości. The host can present instructions and commentary, but cannot create or change game rules or scores.

## Session configuration

- Player count is configurable; eight players is only a suggested preset.
- Team assignment can be automatic or manual.
- Individual play is available only for competitions whose verified rules support it.
- A human host and Pan Presja are both supported. Pan Presja must not require an additional human host/player.
- The host chooses which of the eight approved competitions are included in a session.
- Gra Nerda uses the approved Variant B: two team chess clocks, 20 seconds each, alternating accepted unique answers, with a shared countdown pool per team.
- Bomba is the show finale: each team receives an independent clock of 60 seconds plus its own frozen pre-finale score; the team with more time starts, one player describes while the rest of that team guesses, the configured first describer takes the team's first turn and the queue advances on each later turn for that team, and a fresh random two-word prompt is drawn after each correct answer. Both clocks are public on Studio TV; the first team to run out loses the entire show and the room is marked finished. A random starting team is used only when both clocks tie.
- Usta Usta selects a pair from the active team: one player wears headphones and guesses, while the other silently mouths the phrase without gestures. The turn lasts 60 seconds; then the other team plays with a fresh pair and phrase.
- The lobby displays connected participants, nicknames and team assignments.

## Approved competition catalog

See [COMPETITION_CATALOG.md](COMPETITION_CATALOG.md). The active list is: Merlin, Monro; Szpieg; Bomba; Gra na P; Rewolwer; Cicho tam; Gra Nerda; Usta Usta. Small Talk, Dylematy and Familiada are explicitly excluded.

## Architecture boundaries

The application is divided into:
- `studio`
- `player`
- `control-room`
- `game-engine`
- `host`
- `content`

The game engine owns authoritative state, timers, turn order, validation and scoring. Competition definitions should be data-driven where practical. The host layer is separate from game logic.

## Privacy and reliability

- Private roles, prompts and answers must never be exposed in public Studio state or to other players.
- Each screen has a role-specific data contract and permissions.
- The server is authoritative for session state and scoring.
- State transitions are recorded as events so the host can review and correct mistakes.
- Reconnecting a phone must restore its authorized session state without disrupting the room.
- A player disconnect must not end the entire session.

## Implementation baseline — 23 December 2026

The repository contains an online lobby foundation, including configurable participant capacity, PIN/QR joining, separate Control Room/Studio/Player routes, team assignment, Supabase Realtime public state, private player state, scoreboard corrections and a competition-neutral state-transition engine. The application still requires a live Supabase project and migration setup before a real multi-device session can run.

No real competition should be marked launchable until its user-approved rules are complete and the corresponding source verification and tests are in place. The current generic engine must not imply that a real competition is implemented merely because it can run a synthetic test definition.

## Product rules

1. TV is Studio; phones are player controllers; Control Room is the host interface.
2. Player count is configurable; do not hard-code eight players.
3. Human host and digital Pan Presja are both supported.
4. Competition selection happens before a session.
5. Adapt player roles and team sizes only where the specific competition's rules permit.
6. Private roles and prompts stay private.
7. Competition rules, scoring, turn order and timers belong to the game engine, not Pan Presja.
8. Preserve source rules. Label any digital simplification explicitly.
9. Only the eight approved competitions appear in the active game catalog.
