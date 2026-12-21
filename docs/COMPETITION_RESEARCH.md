# Research note: Merlin Monroe

**Research date:** 21 December 2026  
**Status:** partially understood — implementation remains blocked  
**Catalog key:** `merlin-monroe`  
**Name in the available source material:** Merlin Monroe  
**Alias retained for search:** Marilyn Monroe

## Sources examined

1. **Zero Presji Show #9 — Ruciński, Sikora, Van Bendler, Kadziewicz, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-bendler-kadziewicz-termos/  
   Most useful passage: approximately 01:54–02:21. The transcript states that one participant guesses a character described by a teammate; the clue-giver must avoid three forbidden words assigned to that character; saying a forbidden word or discarding a card earns a negative point; the described turn lasts one minute and aims to get through as many cards as possible. Around 02:31 it says the cards contain real or fictional characters. Around 11 minutes the transcript signals the next team's turn / another round. Around 03:49 and 05:25 it records scoring discussion, but automated speech recognition makes the exact point arithmetic less reliable.
2. **Zero Presji Show #7 — Ruciński, Sikora, Piasecka, Domagała, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/  
   Chapter summary identifies the game as Merlin Monroe and describes guessing characters while avoiding forbidden words. The gameplay excerpts around 09:52–14:15 show timed play, further turns and changing clue-giver/guesser roles. The transcript is automatically generated and its word recognition is noisy.

The two transcripts independently support the same basic mechanic and the title spelling **Merlin Monroe**. Neither transcript is a primary rules document. The original recording must be checked before we label the competition verified.

## Mechanics supported so far

| Element | Current evidence | Confidence |
|---|---|---|
| Objective | Guess as many characters as possible from a teammate's descriptions | High |
| Content | Cards can contain real or fictional characters | Medium–high |
| Forbidden words | Three words are attached to each character/card; clue-giver must avoid them | High |
| Time | One minute is explicitly stated for a turn in episode #9 | High for that episode; cross-episode consistency unconfirmed |
| Penalty | Saying a forbidden word or discarding/skipping a card incurs a negative point | High for the stated episode; exact arithmetic still to verify |
| Positive scoring | Transcript references points for successful answers, but the exact universal rule is not cleanly captured | Medium–low |
| Teams / turns | Teams take turns; episode excerpts show another team's turn and another round | Medium |
| Role changes | Excerpts suggest clue-giver/guesser roles change between turns or rounds | Medium; exact sequence unconfirmed |

## Unresolved rules — must verify against the original video

1. Exact score for a correct answer: +1, or another value?
2. Does a forbidden word always cost exactly −1? Are multiple forbidden words in a single clue multiple penalties or one foul per card?
3. Is skipping a card always −1, and is there any limit on skips?
4. Is the timer always 60 seconds? Does it start on a spoken signal, button press or first clue?
5. Does each team get one turn per round, and how are the clue-giver and guesser roles rotated?
6. Who can see the three forbidden words: only the clue-giver, the host, or all players?
7. Are gestures, sounds, syllables, rhymes, initials, translations, spelling, category clues or proper-name fragments permitted?
8. How are variants, pseudonyms, alternative spellings and partially correct names judged?
9. Can the clue-giver return to a skipped card or is it permanently discarded?
10. What happens on a tie, disputed answer, accidental reveal or interrupted turn?
11. Does the game use the same rules in other seasons/episodes or are there variants?

## Digital adaptation questions

These are product decisions, not established show rules. Do not silently turn them into official mechanics.

- The phone should show the clue-giver the character and its three forbidden words privately. The guesser and TV should not see the hidden answer or forbidden-word list.
- The host/Control Room needs a manual adjudication path for correct answer, foul and skip until automatic rule validation is both lawful and reliable.
- The TV can show the public timer, team currently playing and score, but not the hidden card.
- Timer expiry should end the turn deterministically; the exact end-of-turn scoring must follow the verified source rule.
- The card deck must record whether a card was guessed, skipped or fouled so it cannot be accidentally reused unless the original format permits it.

## Implementation gate

**Do not implement or enable this competition yet.**

The catalogue entry is intentionally `partially-understood`, with `rulesVersion`, `implementationKey`, `verificationReference` and `verifiedAt` unset. The game engine's launch gate must continue to reject it.

The next research task is to inspect the two original recordings at the cited timestamps, compare at least one further episode/season for variants, and resolve the unanswered questions above. Only then should a versioned rules definition and test cases be approved.
