# Research note: Gra na P

**Research date:** 21 December 2026  
**Status:** partially understood — core mechanic repeated across several episodes  
**Catalog key:** `gra-na-p`

## Sources examined

1. **Zero Presji Show S4E4 — Rewanż**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-pawbeats-szczygiel-termos-rewanz/  
   Rules explained around 25:34–26:00; gameplay follows.
2. **Zero Presji Show S5E9 — Szumowski, Przybysz — rewanż**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s5e9-szumowski-przybysz-rucinski-sik/  
   Rules repeated around 16:25–16:40.
3. **Zero Presji Show S4E10 — Rewanż**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s4e10-rewanz/  
   Rules explained around 02:14–02:49.
4. **Zero Presji Show #8 — REWANŻ**  
   Official episode: https://www.youtube.com/watch?v=AGqj8wEUu_s  
   Chapter list places Gra na P at 26:54; 4.5 seconds follows at 50:50.

## Mechanics supported by repeated explanations

| Element | Preliminary finding | Confidence |
|---|---|---|
| Teams | Two teams compete; one player gives clues and one teammate guesses | High |
| Target | The guesser must identify as many one-word answers as possible | High |
| Clue rule | The clue-giver may use only words beginning with the letter P | High |
| Duration | One uninterrupted minute per active team/player pair | High |
| Objective | Maximize the number of correctly guessed words before time expires | High |
| Scoring | Correctly guessed answers contribute to the team's score | Medium — exact value/handling needs confirmation |
| Turn change | The other team gets its own timed attempt | High |

## User-confirmed rules

- Every player on the team takes part; the game is not limited to one fixed clue-giver/guesser pair.
- If the clue-giver uses a word that does not begin with P, the current target word is forfeited and replaced with a new target. This is not a point deduction.

## Unresolved rules — confirm before implementation

1. ~~Does every player in a team get to be the clue-giver/guesser, or is one pair selected for the whole game?~~ Confirmed: every player takes part.
2. Can the clue-giver use multiple P-words in a sentence, and can they repeat the same clue?
3. Are grammatical forms/inflections allowed, as long as the spoken word begins with P?
4. Are gestures, sounds, pointing, spelling or showing objects forbidden?
5. ~~Does saying a word not beginning with P cause a penalty, end the current card, or simply get ignored?~~ Confirmed: the target is forfeited and replaced with a new one.
6. Can the guesser pass/skip a word? Is there a penalty?
7. Are target answers always single words? Can proper names or multiword expressions appear?
8. Is each correct answer worth exactly one point?
9. Are there fixed numbers of turns per team, or does each team get one minute total?
10. Who validates the answer and decides ambiguous cases?

## Digital adaptation considerations (not official rules)

- Keep the secret target word visible only to the clue-giver.
- The guesser and Studio TV must not see the target.
- Use a server-authoritative 60-second timer.
- Host adjudication should resolve correct/skip/foul events; don't rely on automatic speech recognition for Polish word forms.
- Store the answer deck as one-word targets and validate clue restrictions only if the official rule is confirmed.

## Implementation gate

Do not mark this competition verified yet. The central mechanic is consistent across several episode explanations, but role rotation, penalties, clue exceptions and exact scoring need confirmation from the user and original recordings.
