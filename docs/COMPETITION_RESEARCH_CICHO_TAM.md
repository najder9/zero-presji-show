# Research note: Cicho tam!

**Research date:** 21 December 2026  
**Status:** playable prototype implemented; silent acting, no drawing, one-minute turn and one point per correct target are used as a documented source-based adaptation  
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
- The clue-giver does not speak (user-confirmed).
- The clue-giver communicates only by showing/acting out the answer; drawing is not allowed (user-confirmed).
- A one-minute limit is mentioned in the #16 transcript; used by the app prototype.
- In the same episode, the host awards one point for a correctly guessed target; the app prototype uses +1 point and continues with another target while time remains.
- Targets vary in type: sayings/proverbs, films and other phrases appear in the transcript.

## Implemented prototype and remaining assumptions

1. User-confirmed: the clue-giver remains silent, only acts/shows, and does not draw.
2. Prototype defaults from episode #16: 60 seconds per selected actor; +1 point per correctly guessed target; host supplies the next target after each correct answer.
3. The host chooses the active actor and team for each one-minute turn. The host may rotate actors between turns; automated fairness rotation is not yet enforced.
4. The prototype treats silence strictly: no speech or vocal sounds. This is a conservative digital interpretation of “Cicho tam”.
5. Prompt text stays private on the actor's phone; Studio TV shows only the team, actor, timer and public score count.

## Digital adaptation considerations (not official rules)

- Control Room creates a persisted one-minute actor turn and privately sends the target only to that player's phone.
- Studio TV shows the team, actor, timer and correct count without exposing the target.
- Control Room marks a correct target, adds one team point and sends the next target without resetting the minute.
- The target is stored in a private host-only table; public events never include it.
- No drawing canvas, speech or sound is supported.

## Implementation gate

Not verified. The sources establish a charades-like game, but the central “quiet” rule and scoring/turn structure remain unclear.
