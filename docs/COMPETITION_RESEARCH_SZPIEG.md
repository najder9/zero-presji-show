# Research note: Szpieg

**Research date:** 21 December 2026  
**Status:** first host-led playable flow implemented; exact scoring and failed-guess consequences remain unconfirmed  
**Catalog key:** `szpieg`

## Sources examined

1. **Zero Presji Show #11 — Ruciński, Sikora, Krzan, Szumowski, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-krzan-szumowski-termos/  
   The rules are explained around 30:22–30:48. Further details around 31:00–31:38, 34:04–36:19 and 44:34–46:30. This transcript contains the clearest explanation of the two opposing objectives and the flow of questions/guesses.
2. **Zero Presji Show #15 — Ruciński, Sikora, Leja, Chmiel, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-leja-chmiel-termos/  
   Rules explained around 34:47–35:09; gameplay and scoring around 35:29–39:08.
3. **Zero Presji Show #9 — Ruciński, Sikora, Krajewski, Wójcik, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-s4e9-rucinski-sikora-krajewski-wojcik-termos/  
   Rules introduced around 29:32–29:56; examples of questions around 30:09–31:10; end of the game and score around 43:14.
4. **Zero Presji Show #7 — Ruciński, Sikora, Piasecka, Domagała, Termos**  
   Transcript: https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/  
   Further gameplay around 57:17–59:13 and later reveal.

All transcripts are automatic speech-to-text and may contain errors. They support a preliminary model, not final verification against the original recordings.

## Mechanics supported by the transcripts

| Element | Preliminary finding | Confidence |
|---|---|---|
| Secret information | At the start, every participant draws a card. Most cards show the same location; one card says “Szpieg”. | High |
| Two objectives | The spy tries to identify the secret location. The players who know the location try to identify the spy. | High |
| Questioning | The game master asks participants questions about the location. Questions can be general or increasingly specific. | High |
| Answering | Participants answer in turn. The answers must be plausible for someone who knows the location, without making it too obvious to the spy. | High |
| Guessing | Participants can call a guess during the questioning, rather than necessarily waiting until all questions have been asked. | High |
| Spy's guess | The spy may try to name the location. | High |
| Team scoring | In the examples, a correct guess is worth points; one transcript explicitly says five points for a successful guess. A failed guess by a team also awards five points to the opposing side in one example. | Medium |
| End of game | The game ends after the relevant guess/reveal and the score is recorded. Some episodes appear to have multiple question/guess opportunities or rounds. | Medium |
| Question order | At least one episode describes alternating which side is asked first in successive rounds. | Medium |

## Important details visible in the examples

- The hidden location is common to all non-spy players.
- The spy's card identifies the role, not the location.
- The host's questions are asked aloud and everyone hears the answers.
- Questions can concern temperature, how many people are there, materials, sounds, smells, what people do there, or other contextual properties.
- The location players are allowed to guess who the spy is; the spy can guess the location.
- A guess can interrupt the normal question sequence.
- In one episode, the host explains that a guess may be made at any time. In another, a player who guesses incorrectly gives the other side points. The exact timing and consequence of a failed guess may differ between versions.
- The transcript of episode #11 describes five points for a successful guess. Another episode reports a round score of 6:0, so we should not assume the same number of participants or the same scoring breakdown without reviewing the full round.

## Unresolved rules — ask/verify before implementation

1. How many spies are there for a given player count? Always exactly one, or does it scale?
2. Are players divided into two teams, or are all location-holders one side against the spy? In the show, the overall competition has two teams, so the spy may belong to either team.
3. Does the game master choose the location and deal roles, or are both randomized from a deck?
4. Is there one shared location for all non-spies across both teams?
5. Does every player answer one question per round? What is the exact rotation order?
6. Can a player guess the spy at any time? Does a wrong guess immediately end the game, award points to the other side, or merely remove that player's chance?
7. Can the spy guess the location at any time? Does a wrong location guess end the game?
8. Can more than one person make a guess in the same round?
9. What exactly earns points: identifying the spy, identifying the location, surviving/avoiding detection, or some combination?
10. Is five points the standard reward, or does it vary by episode/round/number of players?
11. Does each game contain one location only, or multiple independent location rounds?
12. How are ties and a round with no correct guess resolved?
13. Are there restrictions on answer length, saying “I don't know”, repeating answers, or asking follow-up questions?
14. Can the spy lie freely, or should they try to blend in with plausible answers?
15. How does the optional “Jopek” multiplier interact with this game's score? Treat it as a show-wide meta-rule, not a built-in Szpieg rule, until separately specified.

## Digital adaptation considerations (not official rules)

- Role and location must be delivered privately to each player's phone. The TV and other players must never receive the secret role/location.
- Host Control Room can show public progress and collect guesses, but should not leak hidden role/location to a human host if the original format expects the host to know it? This needs an explicit product decision.
- The app needs an explicit “guess now” action with a clear target: spy or location.
- A wrong guess must not be assigned a penalty until the exact source rule is confirmed.
- The game master question flow could support a free-form question and answer, but the app should not auto-score answers unless an objective scoring mechanism is confirmed.
- A party can play this with variable player counts only after confirming the minimum number of players and how the role/teams scale.

## Implementation boundary

The first implementation slice covers only deterministic role dealing and private card payloads. It deliberately does not implement score changes, guess penalties, automatic question rotation or round completion until those rules are fully confirmed. The existing user-confirmed rule of exactly one randomly selected spy is enforced; the same player may be selected again in the next round.

## Implementation progress — 24 December 2026

- Added a pure game-engine model that deals exactly one spy from the current room roster.
- All non-spies receive the same normalized location; the spy receives only the spy role and never the location.
- Random selection is injectable for deterministic tests and uses no anti-repeat rule.
- Added tests for exactly one spy, location secrecy, repeat selection, invalid rosters and invalid random values.
- Remaining work: persist the round securely, deliver private cards through player phones, and provide host/Studio controls for the question-and-guess flow. Scoring and failed-guess consequences remain intentionally unimplemented pending rule confirmation.


## User-confirmed rules — 21 December 2026

The user reviewed the preliminary description and confirmed that the Szpieg rules above are correct. Two additional implementation rules are explicit:

- There is **always exactly one spy**, regardless of player count.
- At the start of every new turn/round, the spy role is randomly assigned to a player. The same player may randomly receive the spy card again in a later turn; the system must not enforce rotation or prevent consecutive repeats.

These are user-confirmed product rules. They supersede any assumption that the spy must rotate to a different person. The exact scoring values, failed-guess consequences and full question/round sequence still need separate confirmation unless already verified from the original recording.


## Implementation progress — 24 December 2026 (continued)

- Added a host-led activity flow: the Control Room can record questions, spoken answers, the spy's location guess and a player's attempt to identify the spy.
- The Studio displays the public question/answer/guess trail while a round is active.
- On completion, Studio reveals the spy and the secret location; before completion neither is included in public events.
- The activity stream is persisted in the room event log and validates that a location guess is made by the assigned spy, while a spy-identification attempt is made by a non-spy.
- No automatic scoring, failed-guess penalty, or forced question order has been added. Those mechanics remain deliberately host-adjudicated until the exact version is confirmed.
- The current digital flow is therefore a flexible host-led adaptation, not a claim that every episode used an identical question order or scoring rule.


## User-confirmed gameplay rules — 25 December 2026

The user clarified the core round flow and the two competing objectives:

- The game master (Mistrz Gry) asks questions about the secret location. Example: if the location is „więzienie”, the question might be „Czy w tym miejscu je się lody częściej czy rzadziej?”.
- Players who know the location answer plausibly while avoiding answers that reveal the location to the spy.
- The spy does not know the location and must improvise answers that blend in with the other players.
- There are no objectively correct or incorrect answers to the game master's location questions. The game is deduction based on the content and plausibility of the players' answers.
- The location-holders' objective is to identify the spy from the answers. The spy's objective is to guess the location before a player identifies the spy.
- Players may attempt to identify the spy only after a configurable question-turn threshold has been reached. The threshold is configurable but must never be set below **4 question turns**. Once unlocked, a player may make an identification attempt at any time.
- The spy may attempt to guess the location at any time before being identified.
- Do not award points or automatically resolve failed spy-identification/location guesses yet. Their consequences and the scoring system remain unconfirmed.

These rules supersede the earlier assumption that participants' answers are judged as correct/incorrect. The question-answer phase is a bluff/deduction mechanism, not a factual quiz.


## Additional user-confirmed rule — 25 December 2026

- If a team identifies the wrong person as the spy, the entire team loses and the opposing team wins.
- Szpieg is scored at team level: teams are evaluated as a whole; this mechanic does not create individual wins or losses.
- The current deal ends immediately and all cards are dealt again from scratch for a new deal (new secret location and a fresh random spy assignment).
- This is distinct from an objectively incorrect answer to a game-master question: ordinary answers are not judged right or wrong.
- The consequence of an incorrect location guess by the spy is still not confirmed. Do not infer that it ends the deal or apply a penalty automatically.
- The team-level consequence of a wrong spy identification is confirmed; the exact point value for the winning team is still not confirmed.
