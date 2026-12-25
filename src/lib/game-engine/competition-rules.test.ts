import { describe, expect, it } from "vitest";
import {
  createUstaUstaRound,
  createSzpiegRound,
  createSzpiegPrivateAssignments,
  createCichoTamRound,
  getCichoTamRemainingMs,
  recordCichoTamCorrect,
  createUstaUstaPrivateAssignments,
  startUstaUstaTimer,
  getUstaUstaRemainingMs,
  submitTimedUstaUstaGuess,
  completeUstaUstaRound,
  getBombaTeamTimeMs,
  getRandomBombaPrompt,
  getBombaTeamRemainingMs,
  createBombaRound,
  createBombaPrivateAssignments,
  getBombaRemainingMs,
  passBombaAfterCorrectGuess,
  submitBombaWrongAnswer,
  expireBombaRound,
  getUstaUstaRemainingWords,
  getUstaUstaScore,
  createNerdClock,
  getNerdClockRemainingMs,
  submitNerdAnswer,
  recordUstaUstaGuess,
  createRevolverRound,
  submitRevolverGuess,
  resolveMerlinForbiddenWords,
  resolveGraNaPClue,
  createGraNaPTimedRound,
  getGraNaPRemainingMs,
  recordGraNaPCorrectGuess,
  forfeitGraNaPTarget,
  completeGraNaPRound
} from "./competition-rules";

describe("Usta Usta rules", () => {
  function round(prompt = "Ala ma kota i dwa koty") {
    return createUstaUstaRound({
      teamId: "team-a",
      guesserPlayerId: "player-a",
      moutherPlayerId: "player-b",
      prompt
    });
  }

  it("creates a 60-second round for two different players", () => {
    expect(round()).toMatchObject({
      teamId: "team-a",
      guesserPlayerId: "player-a",
      moutherPlayerId: "player-b",
      durationMs: 60_000,
      guessedWordIndexes: []
    });
  });

  it("preserves the original sentence for the player mouthing it", () => {
    const assignments = createUstaUstaPrivateAssignments(round("Ala ma kota! Naprawdę?"));
    expect(assignments[1].payload.prompt).toBe("Ala ma kota! Naprawdę?");
  });

  it("sends the phrase only to the mouther and never to the guesser", () => {
    const assignments = createUstaUstaPrivateAssignments(round("Ala ma kota"));
    expect(assignments).toHaveLength(2);
    expect(assignments[0]).toMatchObject({
      playerId: "player-a",
      privateKind: "usta-usta",
      payload: { role: "guesser" }
    });
    expect(assignments[0].payload).not.toHaveProperty("prompt");
    expect(assignments[1]).toMatchObject({
      playerId: "player-b",
      privateKind: "usta-usta",
      payload: { role: "mouther", prompt: "Ala ma kota" }
    });
  });

  it("preserves the original sentence for the player mouthing it", () => {
    const assignments = createUstaUstaPrivateAssignments(round("Ala ma kota! Naprawdę?"));
    expect(assignments[1].payload.prompt).toBe("Ala ma kota! Naprawdę?");
  });

  it("rejects using one player in both roles", () => {
    expect(() => createUstaUstaRound({
      teamId: "team-a",
      guesserPlayerId: "player-a",
      moutherPlayerId: "player-a",
      prompt: "Dzień dobry"
    })).toThrow("USTA_USTA_PLAYERS_MUST_DIFFER");
  });

  it("awards one point for each correctly guessed word in any order", () => {
    let current = round();
    const guesses = ["koty", "Ala", "dwa", "ma", "kota", "i"];

    for (const guess of guesses) {
      const result = recordUstaUstaGuess(current, guess);
      expect(result.accepted).toBe(true);
      expect(result.scoreDelta).toBe(1);
      current = result.round;
    }

    expect(getUstaUstaScore(current)).toBe(6);
    expect(getUstaUstaRemainingWords(current)).toBe(0);
  });

  it("does not award points for incorrect or duplicate guesses", () => {
    const initial = round("Ala ma kota");
    const first = recordUstaUstaGuess(initial, "Ala");
    const duplicate = recordUstaUstaGuess(first.round, "Ala");
    const incorrect = recordUstaUstaGuess(duplicate.round, "pies");

    expect(first.scoreDelta).toBe(1);
    expect(duplicate.scoreDelta).toBe(0);
    expect(incorrect.scoreDelta).toBe(0);
    expect(getUstaUstaScore(incorrect.round)).toBe(1);
  });

  it("counts repeated words as separate word points", () => {
    const initial = round("raz dwa raz");
    const first = recordUstaUstaGuess(initial, "raz");
    const second = recordUstaUstaGuess(first.round, "raz");

    expect(first.matchedWordIndex).toBe(0);
    expect(second.matchedWordIndex).toBe(2);
    expect(getUstaUstaScore(second.round)).toBe(2);
  });

  it("runs a 60-second authoritative timer and accepts guesses before expiry", () => {
    const timed = startUstaUstaTimer(round("Ala ma kota"), 10_000);
    expect(getUstaUstaRemainingMs(timed, 25_000)).toBe(45_000);
    const guessed = submitTimedUstaUstaGuess(timed, "Ala", 25_000);
    expect(guessed.accepted).toBe(true);
    expect(guessed.scoreDelta).toBe(1);
    expect(getUstaUstaScore(guessed.round)).toBe(1);
  });

  it("ends at 60 seconds and refuses points for guesses at or after expiry", () => {
    const timed = startUstaUstaTimer(round("Ala ma kota"), 1_000);
    expect(getUstaUstaRemainingMs(timed, 61_000)).toBe(0);
    const expired = submitTimedUstaUstaGuess(timed, "Ala", 61_000);
    expect(expired.status).toBe("completed");
    expect(expired.accepted).toBe(false);
    expect(expired.scoreDelta).toBe(0);
    expect(getUstaUstaScore(expired.round)).toBe(0);
    expect(() => submitTimedUstaUstaGuess(expired, "ma", 62_000)).toThrow("USTA_USTA_ROUND_NOT_RUNNING");
  });

  it("allows the host to end a round early", () => {
    const timed = startUstaUstaTimer(round(), 1_000);
    const ended = completeUstaUstaRound(timed, 15_000);
    expect(ended.status).toBe("completed");
    expect(ended.completedAt).toBe(15_000);
    expect(getUstaUstaRemainingMs(ended, 16_000)).toBe(0);
  });

  it("rejects empty prompts and invalid durations", () => {
    expect(() => createUstaUstaRound({
      teamId: "team-a",
      guesserPlayerId: "player-a",
      moutherPlayerId: "player-b",
      prompt: " !!! "
    })).toThrow("USTA_USTA_PROMPT_EMPTY");

    expect(() => createUstaUstaRound({
      teamId: "team-a",
      guesserPlayerId: "player-a",
      moutherPlayerId: "player-b",
      prompt: "Hasło",
      durationMs: 0
    })).toThrow("USTA_USTA_INVALID_DURATION");
  });
});

describe("Bomba team clock allocation", () => {
  it("allocates 60 seconds plus each team's own score, with a 60-second floor", () => {
    expect(getBombaTeamTimeMs(0)).toBe(60_000);
    expect(getBombaTeamTimeMs(15)).toBe(75_000);
    expect(getBombaTeamTimeMs(10)).toBe(70_000);
    expect(getBombaTeamTimeMs(-5)).toBe(60_000);
    expect(() => getBombaTeamTimeMs(1.5)).toThrow("INVALID_BOMBA_SCORE");
  });
});

describe("Merlin, Monro forbidden-word penalty", () => {
  it("applies one minus point and replaces the card for one or several forbidden words", () => {
    expect(resolveMerlinForbiddenWords(1)).toEqual({
      scoreDelta: -1,
      replaceCard: true
    });
    expect(resolveMerlinForbiddenWords(3)).toEqual({
      scoreDelta: -1,
      replaceCard: true
    });
  });

  it("does not apply a penalty or replace the card when no forbidden word was used", () => {
    expect(resolveMerlinForbiddenWords(0)).toEqual({
      scoreDelta: 0,
      replaceCard: false
    });
  });

  it("rejects invalid forbidden-word counts", () => {
    expect(() => resolveMerlinForbiddenWords(-1)).toThrow(
      "INVALID_MERLIN_FORBIDDEN_WORD_COUNT"
    );
  });
});

describe("Gra Nerda — wariant B / zegary szachowe", () => {
  it("starts both teams with 20 seconds and activates the first team", () => {
    const state = createNerdClock("team-a", "team-b", 1_000);
    expect(state.remainingMs).toEqual([20_000, 20_000]);
    expect(state.activeTeamIndex).toBe(0);
    expect(getNerdClockRemainingMs(state, 6_000)).toBe(15_000);
  });

  it("passes the turn only after a correct unique answer", () => {
    const initial = createNerdClock("team-a", "team-b", 1_000);
    const next = submitNerdAnswer(initial, "Warszawa", true, 4_000);

    expect(next.activeTeamIndex).toBe(1);
    expect(next.remainingMs).toEqual([17_000, 20_000]);
    expect(next.acceptedAnswers).toEqual(["warszawa"]);
  });

  it("keeps the active team's clock running after a wrong or repeated answer", () => {
    const initial = createNerdClock("team-a", "team-b", 1_000);
    const wrong = submitNerdAnswer(initial, "Niepoprawna", false, 4_000);
    const valid = submitNerdAnswer(wrong, "Warszawa", true, 6_000);
    const repeated = submitNerdAnswer(valid, "WARSZAWA!", true, 9_000);

    expect(wrong.activeTeamIndex).toBe(0);
    expect(wrong.remainingMs[0]).toBe(17_000);
    expect(repeated.activeTeamIndex).toBe(1);
    expect(repeated.remainingMs[1]).toBe(17_000);
  });

  it("declares the other team the winner when the active clock reaches zero", () => {
    const initial = createNerdClock("team-a", "team-b", 1_000);
    const expired = submitNerdAnswer(initial, "Odpowiedź", false, 21_000);

    expect(expired.status).toBe("completed");
    expect(expired.winnerTeamId).toBe("team-b");
    expect(expired.remainingMs[0]).toBe(0);
  });

  it("rejects identical teams and answers submitted after the clock ends", () => {
    expect(() => createNerdClock("team-a", "team-a", 1_000)).toThrow("INVALID_NERD_TEAMS");
    const initial = createNerdClock("team-a", "team-b", 1_000);
    const expired = submitNerdAnswer(initial, "Odpowiedź", false, 21_000);
    expect(() => submitNerdAnswer(expired, "Kolejna", true, 22_000)).toThrow(
      "NERD_CLOCK_NOT_RUNNING"
    );
  });
});

describe("Rewolwer", () => {
  function round() {
    return createRevolverRound({
      secretWord: "Żółw",
      teamOneId: "team-a",
      teamTwoId: "team-b",
      teamOneClueGiverId: "player-a",
      teamTwoClueGiverId: "player-b"
    });
  }

  it("creates an untimed round with the same secret word for alternating teams", () => {
    expect(round()).toMatchObject({
      secretWord: "żółw",
      activeTeamIndex: 0,
      attemptCount: 0,
      status: "running",
      timerDurationMs: null
    });
  });

  it("switches teams after an incorrect guess and continues without a timer", () => {
    const next = submitRevolverGuess(round(), "zając");
    expect(next.activeTeamIndex).toBe(1);
    expect(next.attemptCount).toBe(1);
    expect(next.status).toBe("running");
    expect(next.timerDurationMs).toBeNull();
  });

  it("ends the round and awards the win to the team that guesses correctly", () => {
    const first = submitRevolverGuess(round(), "zając");
    const won = submitRevolverGuess(first, "ŻÓŁW!");
    expect(won.status).toBe("completed");
    expect(won.winnerTeamId).toBe("team-b");
    expect(won.attemptCount).toBe(2);
  });

  it("rejects multi-word answers and empty guesses", () => {
    expect(() => createRevolverRound({
      secretWord: "dwa słowa",
      teamOneId: "team-a",
      teamTwoId: "team-b",
      teamOneClueGiverId: "player-a",
      teamTwoClueGiverId: "player-b"
    })).toThrow("REVOLVER_REQUIRES_ONE_WORD");
    expect(() => submitRevolverGuess(round(), "!!!")).toThrow("REVOLVER_GUESS_EMPTY");
  });
});

describe("Gra na P timed turns", () => {
  function round() {
    return createGraNaPTimedRound({
      teamId: "team-a",
      clueGiverId: "player-a",
      targetWord: "Żółw",
      now: 1_000
    });
  }

  it("starts a separate uninterrupted 60-second turn for one clue-giver", () => {
    expect(round()).toMatchObject({
      teamId: "team-a",
      clueGiverId: "player-a",
      targetWord: "Żółw",
      durationMs: 60_000,
      correctCount: 0,
      forfeitedCount: 0
    });
    expect(getGraNaPRemainingMs(round(), 11_000)).toBe(50_000);
  });

  it("counts a correct target and replaces it without resetting the minute", () => {
    const next = recordGraNaPCorrectGuess(round(), "Pociąg");
    expect(next.correctCount).toBe(1);
    expect(next.targetWord).toBe("Pociąg");
    expect(next.startedAt).toBe(1_000);
    expect(getGraNaPRemainingMs(next, 21_000)).toBe(40_000);
  });

  it("forfeits a target after an invalid P clue without subtracting points", () => {
    const result = resolveGraNaPClue("Piękny dzień");
    expect(result).toEqual({ valid: false, targetForfeited: true, scoreDelta: 0 });
    const next = forfeitGraNaPTarget(round(), "Pies");
    expect(next.forfeitedCount).toBe(1);
    expect(next.correctCount).toBe(0);
    expect(next.targetWord).toBe("Pies");
  });

  it("requires one-word targets and completes only after the minute expires", () => {
    expect(() => createGraNaPTimedRound({
      teamId: "team-a", clueGiverId: "player-a", targetWord: "dwa słowa", now: 0
    })).toThrow("GRA_NA_P_TARGET_MUST_BE_ONE_WORD");
    expect(() => completeGraNaPRound(round(), 30_000)).toThrow("GRA_NA_P_CLOCK_NOT_EXPIRED");
    expect(completeGraNaPRound(round(), 61_000)).toMatchObject({
      status: "completed",
      completedAt: 61_000
    });
  });
});

describe("Gra na P", () => {
  it("accepts a clue whose words all begin with P", () => {
    expect(resolveGraNaPClue("Piękny poranek")).toEqual({
      valid: true,
      targetForfeited: false,
      scoreDelta: 0
    });
  });

  it("forfeits the current target when any clue word does not begin with P", () => {
    expect(resolveGraNaPClue("Piękny dzień")).toEqual({
      valid: false,
      targetForfeited: true,
      scoreDelta: 0
    });
  });

  it("rejects an empty clue", () => {
    expect(() => resolveGraNaPClue(" !!! ")).toThrow("GRA_NA_P_EMPTY_CLUE");
  });
});


describe("Bomba — finał", () => {
  function round(startingTeamIndex: 0 | 1 = 0) {
    return createBombaRound({
      teamOneId: "team-a",
      teamTwoId: "team-b",
      teamOneScore: 15,
      teamTwoScore: 10,
      startingTeamIndex,
      firstPrompt: "Czarna kawa",
      now: 1_000
    });
  }

  it("gives each team 60 seconds plus its own non-negative score", () => {
    expect(getBombaTeamTimeMs(15)).toBe(75_000);
    expect(getBombaTeamTimeMs(10)).toBe(70_000);
    expect(getBombaTeamTimeMs(-5)).toBe(60_000);
    expect(() => getBombaTeamTimeMs(1.5)).toThrow("INVALID_BOMBA_SCORE");
  });

  it("starts the team with more time and preserves both independent clocks", () => {
    const state = round(1);
    expect(state.remainingMs).toEqual([75_000, 70_000]);
    expect(state.activeTeamIndex).toBe(0);
    expect(state.currentPrompt).toBe("Czarna kawa");
    expect(getBombaTeamRemainingMs(state, 0, 11_000)).toBe(65_000);
    expect(getBombaTeamRemainingMs(state, 1, 11_000)).toBe(70_000);
  });

  it("uses the supplied tie-break when both teams have equal time", () => {
    const state = createBombaRound({
      teamOneId: "team-a", teamTwoId: "team-b",
      teamOneScore: 0, teamTwoScore: 0,
      startingTeamIndex: 1, firstPrompt: "Czarna kawa", now: 1_000
    });
    expect(state.activeTeamIndex).toBe(1);
  });

  it("stops one team's clock and starts the other when the bomb is passed", () => {
    const initial = round();
    const passed = passBombaAfterCorrectGuess(initial, "Zimny prysznic", 11_000);
    expect(passed.activeTeamIndex).toBe(1);
    expect(passed.currentPrompt).toBe("Zimny prysznic");
    expect(passed.promptsUsed).toBe(2);
    expect(passed.remainingMs).toEqual([65_000, 70_000]);
    expect(getBombaTeamRemainingMs(passed, 0, 31_000)).toBe(65_000);
    expect(getBombaTeamRemainingMs(passed, 1, 31_000)).toBe(50_000);
  });

  it("keeps the bomb, prompt and active clock running after a wrong answer", () => {
    const initial = round();
    expect(submitBombaWrongAnswer(initial)).toEqual(initial);
    expect(getBombaRemainingMs(initial, 11_000)).toBe(65_000);
  });

  it("declares the team not holding the bomb as winner when the active team's clock expires", () => {
    const passed = passBombaAfterCorrectGuess(round(), "Zimny prysznic", 11_000);
    const finished = expireBombaRound(passed, 81_000);
    expect(finished.status).toBe("completed");
    expect(finished.winnerTeamId).toBe("team-a");
    expect(finished.remainingMs).toEqual([65_000, 0]);
    expect(finished.completedAt).toBe(81_000);
  });

  it("does not allow early expiry, invalid prompts or a pass after time expires", () => {
    expect(() => expireBombaRound(round(), 20_000)).toThrow("BOMBA_CLOCK_NOT_EXPIRED");
    expect(() => passBombaAfterCorrectGuess(round(), "   ", 2_000)).toThrow("BOMBA_PROMPT_EMPTY");
    expect(() => passBombaAfterCorrectGuess(round(), "Jedno", 2_000)).toThrow("BOMBA_PROMPT_MUST_HAVE_TWO_WORDS");
    expect(passBombaAfterCorrectGuess(round(), "Zimny prysznic", 76_001).status).toBe("completed");
  });

  it("draws random two-word prompts and excludes previously used prompts", () => {
    const first = getRandomBombaPrompt([], () => 0);
    const second = getRandomBombaPrompt([first], () => 0);
    expect(first.split(" ")).toHaveLength(2);
    expect(second.split(" ")).toHaveLength(2);
    expect(second).not.toBe(first);
  });

  it("assigns every teammate a role but sends the prompt only to the active describer", () => {
    const assignments = createBombaPrivateAssignments({
      describerOneId: "d1",
      describerTwoId: "d2",
      teamOnePlayerIds: ["d1", "g1"],
      teamTwoPlayerIds: ["d2", "g2"],
      activeTeamIndex: 1,
      prompt: "Łódź podwodna"
    });
    expect(assignments).toHaveLength(4);
    expect(assignments.find((item) => item.playerId === "d2")?.payload.prompt).toBe("Łódź podwodna");
    expect(assignments.find((item) => item.playerId === "g2")?.payload.role).toBe("guesser");
    expect(assignments.find((item) => item.playerId === "g2")?.payload).not.toHaveProperty("prompt");
    expect(assignments.find((item) => item.playerId === "d1")?.payload.role).toBe("waiting");
    expect(assignments.find((item) => item.playerId === "d1")?.payload).not.toHaveProperty("prompt");
  });

  it("requires the opening and subsequent prompts to contain exactly two words", () => {
    expect(() => createBombaRound({
      teamOneId: "team-a", teamTwoId: "team-b",
      teamOneScore: 0, teamTwoScore: 0,
      startingTeamIndex: 0, firstPrompt: "Pojedyncze", now: 0
    })).toThrow("BOMBA_PROMPT_MUST_HAVE_TWO_WORDS");
    expect(() => createBombaRound({
      teamOneId: "team-a", teamTwoId: "team-b",
      teamOneScore: 0, teamTwoScore: 0,
      startingTeamIndex: 0, firstPrompt: "Za dużo słów", now: 0
    })).toThrow("BOMBA_PROMPT_MUST_HAVE_TWO_WORDS");
  });

  it("rejects invalid teams and empty opening prompts", () => {
    expect(() => createBombaRound({
      teamOneId: "team-a", teamTwoId: "team-a",
      teamOneScore: 1, teamTwoScore: 0,
      startingTeamIndex: 0, firstPrompt: "Hasło", now: 0
    })).toThrow("INVALID_BOMBA_TEAMS");
    expect(() => createBombaRound({
      teamOneId: "team-a", teamTwoId: "team-b",
      teamOneScore: 1, teamTwoScore: 0,
      startingTeamIndex: 0, firstPrompt: "  ", now: 0
    })).toThrow("BOMBA_PROMPT_EMPTY");
  });
});

describe("Cicho tam", () => {
  function round() { return createCichoTamRound({ teamId: "team-a", actorPlayerId: "player-a", targetText: "Czerwony Kapturek", now: 1_000 }); }
  it("creates a silent acting turn with a one-minute timer", () => {
    expect(round()).toMatchObject({ teamId: "team-a", actorPlayerId: "player-a", targetText: "Czerwony Kapturek", durationMs: 60_000, correctCount: 0 });
    expect(getCichoTamRemainingMs(round(), 11_000)).toBe(50_000);
  });
  it("counts a correctly guessed target and replaces it without resetting the minute", () => {
    const next = recordCichoTamCorrect(round(), "Królowa Śniegu");
    expect(next.correctCount).toBe(1); expect(next.targetText).toBe("Królowa Śniegu");
    expect(next.startedAt).toBe(1_000); expect(getCichoTamRemainingMs(next, 21_000)).toBe(40_000);
  });
  it("rejects empty targets and invalid timestamps", () => {
    expect(() => createCichoTamRound({ teamId: "team-a", actorPlayerId: "player-a", targetText: " ", now: 0 })).toThrow("CICHO_TAM_TARGET_REQUIRED");
    expect(() => getCichoTamRemainingMs(round(), 0)).toThrow("INVALID_CICHO_TAM_TIMESTAMP");
  });
});


describe("Szpieg — secret role dealing", () => {
  const players = [
    { playerId: "p1", nickname: "Ada" },
    { playerId: "p2", nickname: "Bartek" },
    { playerId: "p3", nickname: "Celina" },
    { playerId: "p4", nickname: "Dawid" }
  ];

  it("deals exactly one spy and gives every other player the same location", () => {
    const round = createSzpiegRound({
      players, location: "  Stacja   kolejowa ", roundNumber: 1, random: () => 0.5
    });
    const assignments = createSzpiegPrivateAssignments(round);
    expect(round.spyPlayerId).toBe("p3");
    expect(assignments).toHaveLength(4);
    expect(assignments.filter((item) => item.payload.role === "spy")).toHaveLength(1);
    expect(assignments.filter((item) => item.payload.role === "location-holder")).toHaveLength(3);
    expect(assignments.filter((item) => item.payload.role === "location-holder")
      .every((item) => item.payload.location === "Stacja kolejowa")).toBe(true);
  });

  it("never sends the location to the spy or exposes the spy id in player payloads", () => {
    const round = createSzpiegRound({ players, location: "Lotnisko", roundNumber: 1, random: () => 0 });
    const assignments = createSzpiegPrivateAssignments(round);
    const spy = assignments.find((item) => item.payload.role === "spy");
    expect(spy?.payload).not.toHaveProperty("location");
    expect(assignments.every((item) => !JSON.stringify(item.payload).includes(round.spyPlayerId))).toBe(true);
    expect(assignments.filter((item) => item.payload.role === "location-holder"))
      .toHaveLength(3);
  });

  it("does not prevent the same player from being selected in consecutive rounds", () => {
    const first = createSzpiegRound({ players, location: "Muzeum", roundNumber: 1, random: () => 0.25 });
    const second = createSzpiegRound({ players, location: "Teatr", roundNumber: 2, random: () => 0.25 });
    expect(first.spyPlayerId).toBe("p2");
    expect(second.spyPlayerId).toBe("p2");
  });

  it("rejects duplicate players, missing location and invalid random values", () => {
    expect(() => createSzpiegRound({
      players: [{ playerId: "p1" }, { playerId: "p1" }],
      location: "Park", roundNumber: 1, random: () => 0
    })).toThrow("SZPIEG_REQUIRES_TWO_DISTINCT_PLAYERS");
    expect(() => createSzpiegRound({
      players, location: " ", roundNumber: 1, random: () => 0
    })).toThrow("SZPIEG_LOCATION_REQUIRED");
    expect(() => createSzpiegRound({
      players, location: "Park", roundNumber: 1, random: () => 1
    })).toThrow("SZPIEG_INVALID_RANDOM_VALUE");
  });
});
