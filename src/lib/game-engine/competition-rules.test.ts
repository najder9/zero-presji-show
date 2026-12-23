import { describe, expect, it } from "vitest";
import {
  createUstaUstaRound,
  getBombaDurationMs,
  getUstaUstaRemainingWords,
  getUstaUstaScore,
  recordUstaUstaGuess,
  resolveMerlinForbiddenWords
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
    const guesses = ["koty", "Ala", "dwa", "ma", "kota"];

    for (const guess of guesses) {
      const result = recordUstaUstaGuess(current, guess);
      expect(result.accepted).toBe(true);
      expect(result.scoreDelta).toBe(1);
      current = result.round;
    }

    expect(getUstaUstaScore(current)).toBe(5);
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

describe("Bomba finale timer", () => {
  it("uses 60 seconds for a tie", () => {
    expect(getBombaDurationMs(10, 10)).toBe(60_000);
  });

  it("adds one second per point of lead", () => {
    expect(getBombaDurationMs(15, 10)).toBe(65_000);
    expect(getBombaDurationMs(10, 20)).toBe(70_000);
  });

  it("rejects non-integer scores", () => {
    expect(() => getBombaDurationMs(1.5, 0)).toThrow("INVALID_BOMBA_SCORE");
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
