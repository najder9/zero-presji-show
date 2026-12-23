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
| Duration | One uninterrupted minute per active player | High |
| Objective | Maximize the number of correctly guessed words before time expires | High |
| Scoring | Correctly guessed answers contribute to the team's score | Medium — exact value/handling needs confirmation |
| Turn change | Players take individual turns; the next player gets their own minute | User-confirmed |

## User-confirmed rules

- Every player on the team takes a turn as clue-giver; the rest of their team guesses together.
- **Every player gets their own full minute** as clue-giver.
- If the clue-giver uses a word that does not begin with P, the current target word is forfeited and replaced with a new target. This is not a point deduction.

## Unresolved rules — confirm before implementation

1. Can the clue-giver use multiple P-words in a sentence, and can they repeat the same clue?
2. Are grammatical forms/inflections allowed, as long as the spoken word begins with P?
3. Are gestures, sounds, pointing, spelling or showing objects forbidden?
4. Can the guesser pass/skip a word? Is there a penalty?
5. Are target answers always single words? Can proper names or multiword expressions appear?
6. Is each correct answer worth exactly one point?
7. Who validates the answer and decides ambiguous cases?

## Implemented prototype status

- Control Room can start a separate 60-second turn for a selected clue-giver.
- The one-word target is delivered privately to that player's phone; it is not included in public Studio events.
- Control Room checks the entered clue text word by word. If any word does not begin with P, the current target is forfeited and replaced without a score penalty.
- Correctly guessed targets are counted, but the prototype does not automatically add points to the team's score because the exact scoring rule remains unconfirmed.
- The server persists the timer, clue-giver, current target, correct count and forfeited count; the timer survives a Control Room refresh.
- The host selects the next player manually. The current prototype prevents a player who already used their minute in this room from being selected again.

## Digital adaptation considerations (not official rules)

- Keep the secret target word visible only to the clue-giver.
- The guesser and Studio TV must not see the target.
- Use a server-authoritative 60-second timer per player.
- Host adjudication should resolve correct/skip/foul events; don't rely on automatic speech recognition for Polish word forms.
- Store the answer deck as one-word targets and validate clue restrictions only if the official rule is confirmed.

## Implementation gate

Do not mark this competition verified yet. The central mechanic is consistent across several episode explanations, but clue exceptions, exact scoring and answer-validation procedure need confirmation from the user and original recordings.
