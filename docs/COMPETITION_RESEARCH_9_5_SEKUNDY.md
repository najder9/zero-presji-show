# Research note: 9,5 sekundy

**Research date:** 21 December 2026  
**Status:** partially understood — basic challenge and timer confirmed by repeated episode explanations  
**Catalog key:** `9-5-sekundy`

## Sources examined

1. **Zero Presji Show S5E8 — Szumowski, Przybysz**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s5e8-szumowski-przybysz-rucinski-sik/  
   Rules explained around 37:35–37:59.
2. **Zero Presji Show S4E9 — Krajewski, Wójcik**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s4e9-rucinski-sikora-krajewski-wojcik-termos/  
   Rules explained around 17:03–17:18; gameplay and score mentioned around 28:21.
3. **Zero Presji Show S4E2 — Wiśniewski, Mandaryna — Rewanż**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-wisniewski-mandaryna-termos-rewanz/  
   Rules explained around 17:19–17:54; player chooses a question number from 1 to 16.
4. **Zero Presji Show #8 — REWANŻ**  
   Official episode: https://www.youtube.com/watch?v=AGqj8wEUu_s  
   Chapter list calls a similar-looking game “4,5 sekundy” at 50:50. This may be a variant or a separate game; do not merge without checking.

## Mechanics supported by repeated explanations

| Element | Preliminary finding | Confidence |
|---|---|---|
| Challenge | A player answers a prompt/question drawn or selected by the game master | High |
| Time | The player has 10 seconds to give as many valid answers as possible | High |
| Question selection | In at least one episode, player selects a number from 1 to 16 before hearing the question | Medium — may be an episode-specific question deck |
| Scoring | The number of valid answers affects the team's score | Medium — exact scoring formula needs confirmation |
| Referee | The game master asks the question, starts the timer and judges answers | High |
| Game format | Players from the competing teams take individual attempts | Medium — exact rotation and number of attempts unclear |

The title “9,5 sekundy” is used even though the verbal explanation says 10 seconds. Treat the spoken 10-second limit as the observed rule unless the user confirms a 9.5-second technical timer.

## Unresolved rules — confirm before implementation

1. Does each team send every player once, or only a selected player?
2. Does the player choose a question number from 1 to 16 every time, or only in some episodes?
3. Are all questions open-ended “name as many as possible” prompts, or can the format vary?
4. Does the clock start only after the full question is read?
5. Is a response counted only if it is unique, factually correct and not repeated?
6. Can the host reject an answer and keep the clock running?
7. How are points calculated: one point per valid answer, a bonus for winning the head-to-head, or something else?
8. Is there a fixed number of attempts per team?
9. Does the game end after all players have attempted, or after a target score?
10. Is “4,5 sekundy” a later variant of the same format or a separate competition?

## Digital adaptation considerations (not official rules)

- Show the prompt only to the active player and host if the original format requires secrecy; Studio TV can show the audience prompt only if that matches the show.
- Use a server-authoritative 10-second timer, starting after the host confirms the question has been read.
- Allow the host to accept/reject each answer and record a list of unique accepted responses.
- Keep a visible count of accepted answers, but do not assume the count equals the final score until confirmed.

## Implementation gate

Do not mark this competition verified yet. The 10-second answer sprint is clear, but question selection, turn rotation, duplicate handling, scoring and the relationship to “4,5 sekundy” remain unresolved.
