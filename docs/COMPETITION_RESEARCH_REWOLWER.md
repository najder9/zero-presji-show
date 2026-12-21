# Research note: Rewolwer

**Research date:** 21 December 2026  
**Status:** partially understood — core turn structure confirmed; scoring and edge cases remain open  
**Catalog key:** `rewolwer`

## Sources examined

1. **Zero Presji Show #7 — Ruciński, Sikora, Piasecka, Domagała**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/  
   Rules explained around 25:54–26:18.
2. **Zero Presji Show S5E9 — Szumowski, Przybysz**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s5e9-szumowski-przybysz-rucinski-sik/  
   Rules explained around 30:13–30:36.
3. **Zero Presji Show S5E14 — Beat Us!**  
   Official episode: https://www.youtube.com/watch?v=0OHs5POvCy0  
   Chapter list places Rewolwer at 52:34.

## Core mechanic supported by sources and user confirmation

- There is one shared secret word for both teams in a round.
- Each team has one clue-giver for that round; each clue-giver knows the same word.
- One designated clue-giver gives a clue consisting of exactly one word; the rest of their own team collectively try to guess the answer.
- After one guess/attempt, the right to guess passes to the other team; teams alternate.
- On each return to its turn, a clue-giver provides a new one-word association, rather than repeating the previous clue.
- The clue-giver's aim is to lead their own teammate to the answer while misleading the opposing team, which hears the clue too.
- A point goes to the team that guesses the word.
- After a round, a new secret word is drawn and new clue-givers are selected for the next round.

The transcript confirms the shared word, one-word clues, alternating guesses and point awarded to the team that solves it. The user confirms that each team fields one clue-giver per round, new clue-givers and a new secret word are drawn for each round, both teams receive the same word, and the rest of the clue-giver's team guess together.

## User-confirmed rules

- Each team has one clue-giver in a round; the rest of that team guess together.
- New clue-givers are randomly selected for each new round (the previous clue-giver is not automatically retained).
- A new secret word is drawn after the previous word is guessed, and the next round begins with the newly selected clue-givers.
- Both teams have the same secret word in that round.
- Each time their team gets another attempt, the clue-giver gives a new one-word association, trying to guide their teammate to the answer while misleading the opposing team.
- The clue-giver must not say the secret answer itself.
- The secret answer is always a single word.
- There is no time limit; the round continues with teams alternating attempts until one team guesses the secret word.
- The clue-giver must not say the secret answer itself or a derivative/inflected form of that word (e.g. with the answer „piasek”, „piaskowy” is forbidden).
- Unrelated words that merely share a sequence of letters are allowed (e.g. with „kotlet”, „kot” is not forbidden solely because those letters appear at the start).

## Unresolved rules — confirm before implementation

1. What exactly counts as one attempt: one guess by the receiving teammate, or can the team discuss before answering?
2. Are clues limited to exactly one word on every turn, and what happens if a clue is invalid?
3. What happens if a team gives an invalid/multiple-word clue or guesses incorrectly?
4. Does the first team to guess score exactly one point, and how many rounds are played?
5. Are clue-givers selected randomly from the full team roster, with repeats allowed, or must everyone take a turn before someone repeats?
6. Is there a rule for how many rounds are played, or does the competition continue for a fixed number of secret words?

## Digital adaptation considerations (not official rules)

- Deliver the same secret word privately to both clue-givers, not to guessers, the Studio TV or host if the original format requires secrecy from them.
- Alternate guess opportunities between teams and record each attempt.
- Keep clue-giver rotation configurable until the exact rotation rule is confirmed.

## Implementation gate

Do not mark this competition verified yet. The basic mechanic, no-time-limit round flow, and new word/new clue-giver selection per round are confirmed. Invalid clues, exact scoring totals/round count and finer turn details still need confirmation.
