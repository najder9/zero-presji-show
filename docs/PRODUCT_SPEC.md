# Zero Presji Show — product requirements

**Spec version:** 0.1  
**Project baseline:** 21 December 2026

## Product goal

Build a digital, party-friendly version of Zero Presji Show. The TV is the main stage screen, participants use their phones as controllers, and the host can be a person or the original digital character Pan Presja.

This must remain an adaptation of the recognizable show format, not a generic collection of mini-games. Competition rules must be verified against source recordings/transcripts before implementation. Any digital simplification must be clearly documented.

## Experiences

- **Studio (TV):** public show state, teams, score, instructions, timers, transitions and host messages.
- **Player (phone):** join by QR/PIN, choose a nickname, receive private roles/prompts, submit responses and confirmations.
- **Control Room:** configure a session, manage players/teams, start/pause/finish a competition, correct scores and handle exceptions.
- **Pan Presja:** original Polish-speaking male host persona. Agreed styles: Showman, Sarkasta, Gentleman and Bez litości. The host can present instructions and commentary, but cannot create or change game rules or scores.

## Session configuration

- Player count is configurable; eight players is only a suggested preset.
- Team assignment can be automatic or manual.
- Individual play is available only for competitions whose verified rules support it.
- A human host and Pan Presja are both supported. Pan Presja must not require an additional human host/player.
- The lobby displays connected participants, nicknames and team assignments.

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

## First milestone: lobby foundation

1. Create a room and generate a PIN/QR.
2. Let participants join from their phones and choose nicknames.
3. Configure player count and team count.
4. Support manual and automatic team assignment.
5. Choose a human host or Pan Presja.
6. Display a synchronized lobby on the TV and in Control Room.
7. Make reconnecting and removing a participant safe.

## Implementation status — 21 December 2026

The repository now contains the first online lobby foundation:
- configurable participant capacity (2–32) and 2–4 teams;
- anonymous room creation/joining with a PIN and QR invite;
- separate Control Room, Studio TV and Player routes;
- manual and balanced random team assignment;
- human/Pan Presja configuration with four persona choices;
- public lobby state synchronized through Supabase Realtime;
- private player state protected by role-based RLS;
- a TV-only Studio membership that can read public room data but not private roles or prompts;
- a generic scoreboard with reasoned, event-backed score corrections and reversals.

The application has not yet been connected to a live Supabase project. Applying the migrations and adding the project URL/publishable key are required before the online flow can be used by a real group.

A tested, competition-neutral state-transition module now models run lifecycle, pause/resume timers, turns and rounds. It refuses to create a run from any catalog item whose rules are not verified. This module is not persisted or wired to the live Control Room yet; see [GAME_ENGINE.md](GAME_ENGINE.md).

The scoreboard is deliberately generic. No game-specific scoring rule, phase, turn order or timer has been implemented. Those require verified competition definitions.

## Competition research status

Partially understood: Szpieg, Gra na P, Rewolwer, Zero Presji/final bomb and Jopek. Their exact turn order, edge cases and scoring still need source verification.

Names requiring research before implementation include Marilyn Monroe, Bomba, Dylematy, Small Talk, Usta Usta, Gra Nerda/Zegar Nerda, Familiada, 9.5 sekundy, Ankietowani, Ciche tam/Quiet there!, Tire Shot/Strzał w oponę and Para Rira Raj.

Never infer rules from a competition title alone.
