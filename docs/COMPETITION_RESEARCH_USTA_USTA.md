# Research note: Usta Usta

**Research date:** 21 December 2026  
**Status:** partially understood — core communication mechanic found; timing, scoring and exact gesture restrictions remain open  
**Catalog key:** `usta-usta`

## Sources examined

1. **Zero Presji Show S4E6 — Ruciński, Sikora, Orłoś, Sikorski, Termos (Rewanż)**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-orlos-sikorski-termos-rewanz/  
   The host explains the mechanic around 23:40–25:38: one player wears headphones and cannot hear anything except loud music; their teammate tries to communicate the answer through gestures/movement. The host explicitly says shouting is not allowed.
2. **Zero Presji Show S4E12 — Kot, Meyer (Rewanż)**  
   Episode page: https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-s4e12-rucinski-sikora-kot-meyer-termos-rewanz  
   The episode description confirms Usta Usta is one of the five games in the episode.
3. **Zero Presji Show S4E14 — Rutek, Woronowicz**  
   Episode page: https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-s4e14-rucinski-sikora-rutek-woronowicz-termos  
   The episode description confirms Usta Usta is included in the competition lineup.

## Core mechanic supported by source

- One player wears headphones with loud music and cannot hear the clue-giver.
- A teammate communicates the target answer using gestures/body movements.
- Shouting or calling out the answer is not allowed.
- The headphone-wearing player tries to guess what the teammate is communicating.

The S4E6 transcript contains the clearest explanation. The other episode pages corroborate that this is a recurring named competition.

## Unresolved rules — confirm before implementation

1. Is the clue-giver allowed to speak at all, or is only shouting/clearly saying the answer prohibited?
2. Can the clue-giver use only gestures, or can they also mime actions and use the whole body?
3. Is lip-reading allowed for the player wearing headphones?
4. Is there a fixed time limit per word or per turn?
5. Does the team try to guess multiple words in one turn?
6. How are correct answers, skips and invalid clues scored?
7. Do players rotate roles, and does each team get the same number of turns?

## Digital adaptation considerations (not official rules)

- The player assigned as guesser needs a private prompt display? This should be avoided: the guesser must not see the answer.
- The clue-giver receives the answer privately; the guesser wears headphones in the live format, while the app can show a timer and answer count without revealing the prompt.
- If the game is played remotely, audio routing/headphone checks may be needed, but the original live format should remain the reference.

## Implementation gate

Not verified. The basic headphones + silent visual clue mechanic is established, but scoring, timing, role rotation and the exact boundary on speaking need confirmation.
