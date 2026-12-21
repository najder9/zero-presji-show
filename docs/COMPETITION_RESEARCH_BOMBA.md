# Research note: Bomba

**Research date:** 21 December 2026  
**Status:** partially understood — core loop visible, full scoring/handicap rules unresolved  
**Catalog key:** `bomba`

## Sources examined

1. **Zero Presji Show #7 — Ruciński, Sikora, Piasecka, Domagała, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/  
   Detailed rules and gameplay around 67:00–69:44. The transcript describes the time handicap, alternating possession of the ticking bomb, two-word cards, and the losing condition.
2. **Zero Presji Show #13 — Ruciński, Sikora, Modzelewski, Wrona, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-modzelewski-wrona-termos/  
   Rules repeated around 52:41–53:22; confirms the same general mechanism.
3. **Zero Presji Show #15 — Ruciński, Sikora, Leja, Chmiel, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-leja-chmiel-termos/  
   Rules around 45:33–46:45; another episode-level repetition of the same game.
4. **Zero Presji Show S5E8 — Szumowski, Przybysz**  
   Original episode: https://www.youtube.com/watch?v=svgvvdIixTs  
   The official chapter list labels the final game “Bomb” at 01:10:38.
5. **Zero Presji Show S5E14 — Beat Us!**  
   Original episode: https://www.youtube.com/watch?v=0OHs5POvCy0  
   The official chapter list lists Spy, Quiet There!, Revolver and P-game, but not the Bomb. This is a useful reminder that not every episode contains every competition.

## Mechanics supported by multiple transcripts

| Element | Preliminary finding | Confidence |
|---|---|---|
| Teams | Two teams/paired players alternate possession of a ticking bomb | High |
| Cards | The active clue-giver draws a card with a two-word phrase | High |
| Clue | One teammate describes the two-word phrase so their partner can guess it | High |
| Transfer | Once the teammate guesses correctly, the bomb is passed to the opposing team | High |
| Next turn | The opposing team takes a card and tries to solve it before passing the bomb back | High |
| Timer | The bomb has a hidden/unknown countdown and eventually explodes | High |
| Loser | The team holding the bomb when it explodes loses the game; in some episode explanations this also means losing the episode/match | High |
| Handicap | The team currently behind starts with a delay before it may draw its first card; the delay is based on the score difference | High |
| Handicap formula | One transcript describes score difference divided by a divisor; examples use different divisors (2 or 4) and rounded seconds | Medium — likely episode/game-specific configuration |
| Answer format | The card contains a two-part/two-word phrase (example in transcript: “łódź podwodna”) | High |

## Important nuance

The transcripts repeatedly describe a handicap for the team currently behind: it must wait a calculated number of seconds before drawing its next card. One episode describes dividing the score gap by 4, while other episodes use division by 2. This suggests a configurable or episode-specific divisor, not one universal fixed formula. Do not hardcode a divisor until the user confirms the intended version.

The timer is not described as a normal fixed-duration round. The bomb itself determines when the game ends. The exact random duration, sound/visual warnings and whether the countdown is visible to anyone are not established by these transcripts.

## Unresolved rules — confirm before implementation

1. Is the bomb duration randomized? If yes, what is the minimum and maximum?
2. Is the countdown hidden from every player, including the host, or can the host see it?
3. Is the handicap divisor always 2, always 4, or configured per episode/game? How is rounding handled?
4. Is the handicap calculated from the score difference at the start of the game, and does it apply only once at the beginning?
5. Does the disadvantaged team wait before drawing its first card only, or before every card/turn?
6. Do teams alternate after every correctly guessed card, with no other way to pass the bomb?
7. What happens if a team cannot guess, says “pass”, or makes an invalid clue?
8. Are clues subject to restrictions (forbidden words, gestures, syllables, spelling, rhymes)?
9. Does a wrong guess leave the bomb with the same team and the timer running?
10. Does the game always end immediately at the explosion, with no tie-break or last chance?
11. Does losing the Bomb always decide the episode, or only the competition/game points in some formats?
12. How are points awarded if the game is used as a regular competition rather than as the final winner-takes-all game?

## Digital adaptation considerations (not official rules)

- A virtual bomb can be represented by a server-authoritative deadline, with a randomized duration if confirmed.
- The active clue-giver should privately see the two-word card. The guesser and Studio TV must not see the answer.
- The host should be able to confirm a correct answer, which atomically transfers possession to the other team.
- The timer must continue during card changes and network latency; no client may reset or pause it.
- A team handicap should be a server-side gate on when that team can draw/activate a card, not a client-side delay that can be bypassed.
- The app should log each solved card, bomb transfer, handicap and explosion as separate events.
- Avoid voice recognition or automatic answer matching in the first version; host adjudication is safer.

## Implementation gate

**Do not implement or enable this competition yet.** The central loop is well supported by repeated transcript explanations, but bomb duration, exact handicap calculation, pass/invalid-clue handling, clue restrictions and the scoring consequence need confirmation. The original recordings should be reviewed before the rules are marked verified.
