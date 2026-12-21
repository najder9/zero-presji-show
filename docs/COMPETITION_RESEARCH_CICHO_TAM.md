# Research note: Cicho tam!

**Research date:** 21 December 2026  
**Status:** researching — basic format identified, exact clue-giving restriction needs confirmation  
**Catalog key:** `cicho-tam`

## Sources examined

1. **Zero Presji Show #15 — Ruciński, Sikora, Leja, Chmiel, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-leja-chmiel-termos/  
   Segment begins around 67:04. The host introduces it as ordinary charades, but with a “Cicho tam” twist. The transcript includes instructions about a four-word saying and indicating the last word, but the transcript alone does not establish the full clue rule.
2. **ZERO PRESJI #16 — Ruciński, Sikora, Połać, Gapek**  
   Transcript: https://sozai.app/transcript/zero-presji-rucinski-sikora-polac-gapek/  
   Segment begins around 58:37. The host again introduces it as ordinary charades, but quiet. A player says they will draw; the team guesses, and the transcript mentions a one-minute limit.
3. **ZERO PRESJI SHOW S5E14 — Beat Us!**  
   Official episode: https://www.youtube.com/watch?v=0OHs5POvCy0  
   Chapter list places “Quiet there!” at 36:12.

## Preliminary mechanic supported by sources

- The competition is presented as a variant of ordinary charades.
- The active team tries to guess a phrase/answer from clues given by a teammate.
- At least one observed round uses drawing as a clue method.
- A one-minute limit is mentioned in the #16 transcript.

## Unresolved rules — confirm before implementation

1. What exactly does “Cicho tam” prohibit: speaking by the clue-giver, speaking by the guessing team, or something else?
2. Is drawing always allowed, or are clues normally acted out?
3. Does the clue-giver change after each word/card or only between rounds?
4. Is the target always a multiword saying/phrase, or can it be a single word?
5. Does each correctly guessed answer score one point? How are skipped/invalid clues handled?
6. Is the one-minute limit used for every team's turn?

## Digital adaptation considerations (not official rules)

- Do not implement until the silent/clue restriction is confirmed.
- If drawing is part of the actual rules, provide a private drawing canvas for the clue-giver and expose it only to the guessing team; otherwise a public canvas may reveal information to the other team.

## Implementation gate

Not verified. The sources establish a charades-like game, but the central “quiet” rule and scoring/turn structure remain unclear.
