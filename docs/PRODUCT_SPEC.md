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

## Current prototype boundary

The first committed UI is a local browser prototype. It is not yet a multi-device session. It does not issue real PINs/QR codes, persist rooms, authenticate players, synchronize state or protect private player data on a backend. Those capabilities require the server/realtime milestone.

## Competition research status

Partially understood: Szpieg, Gra na P, Rewolwer, Zero Presji/final bomb and Jopek. Their exact turn order, edge cases and scoring still need source verification.

Names requiring research before implementation include Marilyn Monroe, Bomba, Dylematy, Small Talk, Usta Usta, Gra Nerda/Zegar Nerda, Familiada, 9.5 sekundy, Ankietowani, Ciche tam/Quiet there!, Tire Shot/Strzał w oponę and Para Rira Raj.

Never infer rules from a competition title alone.
