# Research note: Merlin, Monro

**Research date:** 21 December 2026  
**Status:** partially understood — implementation remains blocked  
**Catalog key:** `merlin-monroe`  
**Title used in source transcripts:** “Merlin, Monro” (also transcribed as “Merlin Monroe”)  
**Search aliases:** “Merlin Monroe”, “Marilyn Monroe”

## Sources examined

1. **Zero Presji Show #9 — Ruciński, Sikora, Van Bendler, Kadziewicz, Termos**  
   Original recording (Kanał Komediowy): https://www.youtube.com/watch?v=sDFErYT-wkI  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-bendler-kadziewicz-termos/  
   The transcript introduces “Merlin, Monro” around 01:54. It states the basic roles, three forbidden words, a negative point for using a forbidden word or discarding a card, a one-minute turn and cards containing real or fictional characters. It also shows an apparent foul for saying a forbidden word and subsequent score counting. The transcript is automatically generated, so the exact wording and arithmetic require video verification.
2. **Zero Presji Show #2 — Ruciński, Sikora, Walaszczyk, Chałupka, Termos (Rewanż)**  
   Original recording (Kanał Komediowy): https://www.youtube.com/watch?v=pvI6HldhGV4  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-rewanz-3/  
   Most useful passage: 03:13–03:56. It independently repeats the roles, the three forbidden words, the negative point for a taboo word or skipping a card, and the warning sound for a foul. At 04:52 the end of the first one-minute turn is called; the next turn begins around 05:16 and another round is introduced around 06:40. Around 06:55 and 12:44 the teams' totals are counted. The transcript also captures disputes about whether an answer/forbidden word occurred before or after time; the exact adjudication rule is not clear.
3. **Zero Presji Show #7 — Ruciński, Sikora, Piasecka, Domagała, Termos**  
   Original recording (Kanał Komediowy): https://www.youtube.com/watch?v=MBW5K1gIztU  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/  
   The transcript's chapter summary identifies “Merlin Monroe” and describes guessing characters while avoiding forbidden words. The gameplay excerpts show further timed turns and rounds. Its automated transcription is noisy, and its chapter timestamps should not be treated as a substitute for checking the recording.

The #2 and #9 transcripts give the clearest rule-level evidence; #7 independently identifies the same game and supports its recurring presence. The original recordings are linked above for the required next verification pass. The same basic format is independently described in three episode transcripts (#2, #7 and #9). In #2, the source text around 03:13–03:56 explicitly names the three forbidden words and both −1 penalties; around 04:52 the first turn ends; around 05:16 another participant begins; and around 06:55 the score is counted again. This is a stronger signal than a single transcript, but all three are automated speech-to-text outputs. They are supporting evidence, not primary rules documents.

## Mechanics supported so far

| Element | Evidence across transcripts | Confidence |
|---|---|---|
| Objective | One participant guesses a character described by a teammate | High |
| Cards | Characters may be real or fictional | High for episode #9 |
| Forbidden words | Three words are attached to a character/card; the clue-giver must avoid them | High |
| Time | One minute is explicitly stated in #9; a one-minute turn boundary is also audible in #2 | High |
| Penalty | A forbidden word or discarding/skipping a card incurs a negative point | High |
| Correct answer score | User-confirmed rule for this digital implementation: +1 for each correctly guessed character | Confirmed by user; source-video verification remains open |
| Extra/bonus points | No reliable evidence of a formal discretionary bonus rule; “super punkt” may simply praise an accepted clue/answer | Low |
| Teams and turn sequence | A clue-giver and guesser are paired within a team; #2 shows the next participant/team beginning a new timed turn at about 05:16 | Medium–high |
| Role rotation | The excerpts suggest different participants take the clue-giver/guesser roles in later turns, but the exact rotation pattern is not stated clearly | Medium |

## Unresolved rules — must verify against the original video

1. The user confirmed the scoring rule for this implementation: each correct character is +1, any taboo on a card is one foul worth −1, and skipping a card is −1. Multiple taboo words on the same card do not stack penalties; the card is then changed. Verify against original recordings before marking the rule source-verified.
2. The user confirmed that this implementation uses one uninterrupted 60-second run of cards: the timer starts once and does not stop between cards. Whether every source-show version uses exactly the same timing still needs verification against the recordings.
3. Does each team get one 60-second turn per round? How are clue-giver and guesser roles rotated?
4. Who can see the three forbidden words: only the clue-giver, the host, or all participants?
5. Are gestures, sounds, syllables, rhymes, initials, translations, spelling, category clues or name fragments permitted?
6. How are aliases, pseudonyms, alternative spellings and partially correct names judged?
7. Can the clue-giver return to a skipped card or is it permanently discarded?
8. Who adjudicates a disputed answer or accidental taboo word? Is the warning sound purely informational or does it trigger an automatic penalty?
9. Is there any separate bonus-point rule, or are remarks such as “super punkt” simply the normal point for an accepted answer?
10. What happens on a tie, interrupted turn or technical failure?
11. Are there episode/season variants to the deck, timer, role rotation or scoring?

## Digital adaptation questions

These are product decisions, not established show rules. Do not silently turn them into official mechanics.

- The clue-giver's phone should privately show the character and its three forbidden words. The guesser and TV must not see the hidden answer or taboo list.
- The host/Control Room needs a manual adjudication path for correct answer, foul and skip. A foul is a single −1 resolution per card regardless of whether one, two or all three taboo words were spoken; the card is then replaced automatically.
- The user confirmed that a turn is a continuous sequence of cards for one uninterrupted minute. Correct, foul and skip all resolve the current card and immediately trigger AI generation of the next one; the server timer keeps running during generation. Timer expiry automatically completes the turn and blocks further scoring.
- When the minute ends, the round is summarized and play then passes to the next team. The exact team-order/selection rule is still to be confirmed.
- A team completes as many turns/rounds as it has players, so every member of that team gets an opportunity to be the describer. In a full team cycle, each player should describe once; the precise order and guesser rotation still need confirmation.
- The TV can show the public timer, team currently playing and score, but not the hidden card.
- Timer expiry should end the turn deterministically; the resulting scoring must follow the verified source rule.
- Every card needs a server-side status (unseen, active, guessed, skipped/fouled) and event history, with reuse only if the original format permits it.
- A digital warning sound can notify of a host-confirmed foul, but the app must not infer a foul solely from the transcript or voice recognition in the MVP.

## Digital card-deck prototype — 21 December 2026

A first technical slice is now implemented without changing the research gate above:

- The earlier prototype had a curated bank of 59 cards (20 real people and 39 fictional characters). The active Control Room flow now asks AI for a fresh card at each click instead of relying on that fixed bank.
- The host selects the describer in Control Room; the server asks the OpenAI Responses API for a new card in strict JSON and sends it to that player's private screen.
- The answer and forbidden words are stored in the existing private player-state table. The other participants and Studio TV do not receive the card in their public data.
- The database records each AI-generated card and its aliases per room. It serializes writes by locking the room row and rejects a previously used name or alias, including concurrent requests.
- A character or any registered alias cannot repeat in the same room session. There is no fixed deck to exhaust; the AI is asked for a genuinely different character. History remains even if the player who received a card leaves the room.
- Public event history records the recipient and remaining deck count, but never stores the character or forbidden words.

This is an AI card-generation and private-delivery prototype, **not a verified or complete implementation of Merlin, Monro**. The game remains blocked in the competition catalogue. The scoring values, single-penalty foul handling and uninterrupted one-minute card sequence are confirmed by the user (+1 correct, −1 per fouled card regardless of the number of taboo words, −1 skip; the next card follows automatically while the same timer continues), but have not yet been verified against the original recordings. Foul adjudication details, skip handling, role rotation and end-of-round logic still need approval from the recordings. The timer and score must not be inferred solely from the current AI transcripts.

## Implementation gate

**Do not implement or enable this competition yet.**

The catalogue entry is intentionally `partially-understood`, with `rulesVersion`, `implementationKey`, `verificationReference` and `verifiedAt` unset. The game engine's launch gate must continue to reject it.

Next step: inspect the original recordings at the cited timestamps, compare one further episode/season directly, and resolve the unanswered questions. Only then should a versioned rules definition, deterministic scoring contract and edge-case tests be approved.
