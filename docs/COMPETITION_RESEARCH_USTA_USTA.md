# Research note: Usta Usta

**Research date:** 21 December 2026  
**Status:** partially understood — core mechanic and scoring confirmed by user; timing and role rotation remain open  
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

## Core mechanic — user-confirmed rules

- Each team uses a pair of **two randomly selected players** for each turn: one clue-giver and one guesser. Draw a fresh pair every time that team plays.
- The clue-giver must remain completely silent.
- The target is communicated by the movement of the clue-giver's lips; the guesser reads the lips.
- No gestures or body-language clues are allowed.
- The target is usually a sentence.
- Scoring is per correctly guessed word within the sentence: **1 point for each word guessed correctly**, not one point for the whole sentence.
- Words may be guessed in **any order**; the team must identify every word in the sentence.
- The team has **60 seconds** to guess the words in the sentence.
- When time expires, the guesser says which words they managed to identify.
- The team receives **1 point for each word** the guesser reports as correctly guessed; then the turn passes to the next team.
- Each round contains exactly **one target phrase/sentence**.
- Each correctly guessed word in the target sentence is worth **1 point**.

The source transcript describes a headphones/music variant with visual clues. The user-confirmed format for this project is stricter and specifically uses lip-reading without gestures. Do not silently substitute the source's gesture mechanic for the confirmed project rule.

## Unresolved rules — confirm before implementation

1. Are there any restrictions on repeating a word or changing an earlier guess before the final report?
4. How are incorrect guesses and skips handled?
5. A new random pair is drawn for each team's turn; do not keep the same pair assigned for the whole game.

## Digital adaptation considerations (not official rules)

- The player assigned as guesser needs a private prompt display? This should be avoided: the guesser must not see the answer.
- The clue-giver receives the answer privately; the guesser wears headphones in the live format, while the app can show a timer and answer count without revealing the prompt.
- If the game is played remotely, audio routing/headphone checks may be needed, but the original live format should remain the reference.

## Implementation gate

Not verified. The basic headphones + silent visual clue mechanic is established, but scoring, timing, role rotation and the exact boundary on speaking need confirmation.
