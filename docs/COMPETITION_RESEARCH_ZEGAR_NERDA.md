# Research note: Zegar Nerda / Gra Nerda

**Research date:** 21 December 2026  
**Status:** partially understood — at least two distinct rule sets appear under closely related names  
**Catalog key:** `zegar-nerda`

## Sources examined

1. **Zero Presji Show #15 — Ruciński, Sikora, Leja, Chmiel**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-leja-chmiel-termos/  
   Zegar Nerda rules are explained around 40:17; gameplay continues through approximately 45:33.
2. **Zero Presji Show #7 — Ruciński, Sikora, Piasecka, Domagała**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/  
   Zegar Nerda rules are explained around 43:43.
3. **Zero Presji Show S4E10 — Rewanż**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s4e10-rewanz/  
   A distinct game called Gra Nerda is explained around 26:48.

## Zegar Nerda — mechanic supported by transcripts

- Teams use chess clocks, each initially set to 20 seconds.
- A host asks a question that has multiple possible answers.
- Teams alternate giving answers.
- When a player gives an accepted answer, they stop their own clock; the question/turn passes to the other team.
- The team whose clock runs out while answering loses.
- In the #15 example, teams first choose a category; the host starts the first team's clock and indicates which team answers first.
- The #15 transcript describes a later adjustment/handicap for the team that is behind, but the available excerpt is not sufficient to specify its complete calculation for this game.

The transcript summary also indicates categories and that an answer can be given by any teammate, but the exact rules for repeating answers, invalid answers, and how the question ends are not fully established.

## Gra Nerda — appears to be a different format

In S4E10, the host explains a separate game named **Gra Nerda**:
- The host asks a question.
- Players answer alternately.
- Each player has 10 seconds.
- A player who hesitates/does not answer in time is eliminated.
- The game ends when only one player remains.

Do not merge these rules with Zegar Nerda without further evidence. The S4E10 transcript describes Gra Nerda without chess clocks, while the other transcripts describe Zegar Nerda with team chess clocks.

## Unresolved rules — confirm before implementation

1. In Zegar Nerda, can any member of the active team give an answer, or only the designated player?
2. Does the same question continue until a team runs out of time, and can answers already given be repeated?
3. What counts as an invalid answer, and who judges it?
4. Does the 20-second clock reset or continue across the entire category/question?
5. How many categories/questions are played, and how is the winner of the competition determined?
6. Is the handicap for the team behind part of Zegar Nerda itself or a separate episode-level rule?
7. For Gra Nerda, are players eliminated individually after a timeout, and what happens after an invalid/repeated answer?

## Digital adaptation considerations (not official rules)

- Treat Zegar Nerda and Gra Nerda as separate competitions until proven otherwise.
- For Zegar Nerda, server-authoritative clocks are important; the public Studio screen can show both team clocks and the current answering team.
- Do not expose private answers; in this format the question and answers appear to be public, but verify the exact setup before implementation.

## Implementation gate

Do not mark either format verified. The broad mechanics are distinguishable, but timing, validation, repeated answers, scoring and elimination details still need confirmation.
