import { describe, expect, it } from "vitest";
import type { CompetitionCatalogItem } from "../content/competition-catalog";
import {
  abortRun,
  advanceTurn,
  completeRun,
  createCompetitionRun,
  getRemainingTimeMs,
  pauseRun,
  resumeRun,
  startRun
} from "./transitions";

const verifiedDefinition: CompetitionCatalogItem = {
  key: "test-competition",
  title: "Testowa konkurencja",
  researchStatus: "verified",
  summary: "Testowy kontrakt zweryfikowanej konkurencji.",
  knownMechanics: ["Mechanika jest testowa."],
  openQuestions: [],
  rulesVersion: "1.0.0",
  implementationKey: "test-competition-v1",
  verificationReference: "CI fixture only",
  verifiedAt: "2026-12-21T00:00:00.000Z"
};

function createRun(timerDurationMs: number | null = 60_000) {
  return createCompetitionRun(verifiedDefinition, {
    id: "run-1",
    turnOrder: ["player-a", "player-b", "player-c"],
    timerDurationMs,
    now: 1_000
  });
}

describe("competition run creation", () => {
  it("blocks competitions whose rules are not verified", () => {
    const unverified = {
      ...verifiedDefinition,
      researchStatus: "partially-understood" as const,
      rulesVersion: null,
      implementationKey: null,
      verificationReference: null,
      verifiedAt: null
    };

    expect(() =>
      createCompetitionRun(unverified, {
        id: "blocked-run",
        now: 1_000
      })
    ).toThrow("COMPETITION_RULES_NOT_VERIFIED");
  });

  it("creates a ready run with a stable first turn and timer", () => {
    const run = createRun();

    expect(run.status).toBe("ready");
    expect(run.roundNumber).toBe(1);
    expect(run.activeTurnIndex).toBe(0);
    expect(run.timerRemainingMs).toBe(60_000);
    expect(run.rulesVersion).toBe("1.0.0");
    expect(run.revision).toBe(0);
  });

  it("rejects duplicated players in the turn order", () => {
    expect(() =>
      createCompetitionRun(verifiedDefinition, {
        id: "duplicate-turns",
        turnOrder: ["player-a", "player-a"],
        now: 1_000
      })
    ).toThrow("DUPLICATE_PLAYER_IN_TURN_ORDER");
  });

  it("rejects invalid timer duration", () => {
    expect(() =>
      createCompetitionRun(verifiedDefinition, {
        id: "bad-timer",
        timerDurationMs: 0,
        now: 1_000
      })
    ).toThrow("INVALID_TIMER_DURATION");
  });
});

describe("competition run lifecycle", () => {
  it("starts, pauses and resumes a timer without losing remaining time", () => {
    const initial = createRun();
    const started = startRun(initial, 1_000);

    expect(started.run.status).toBe("running");
    expect(started.event.type).toBe("run_started");

    expect(getRemainingTimeMs(started.run, 11_000)).toBe(50_000);

    const paused = pauseRun(started.run, 11_000);
    expect(paused.run.status).toBe("paused");
    expect(paused.run.timerRemainingMs).toBe(50_000);
    expect(paused.run.timerStartedAt).toBeNull();

    const resumed = resumeRun(paused.run, 30_000);
    expect(resumed.run.status).toBe("running");
    expect(getRemainingTimeMs(resumed.run, 40_000)).toBe(40_000);

    expect(resumed.run.revision).toBe(3);
  });

  it("does not allow pausing after the timer has expired", () => {
    const started = startRun(createRun(5_000), 1_000);

    expect(() => pauseRun(started.run, 6_000)).toThrow("TIMER_EXPIRED");
  });

  it("completes a running run and prevents further transitions", () => {
    const started = startRun(createRun(), 1_000);
    const completed = completeRun(started.run, 10_000);

    expect(completed.run.status).toBe("completed");
    expect(completed.run.timerRemainingMs).toBe(51_000);
    expect(completed.run.timerStartedAt).toBeNull();
    expect(() => resumeRun(completed.run, 11_000)).toThrow(
      "INVALID_RUN_TRANSITION:completed"
    );
  });

  it("aborts a run with an auditable reason", () => {
    const aborted = abortRun(createRun(), 2_000, "Przerwano z powodu błędu");

    expect(aborted.run.status).toBe("aborted");
    expect(aborted.event).toMatchObject({
      type: "run_aborted",
      reason: "Przerwano z powodu błędu",
      revision: 1
    });
  });
});

describe("turn order", () => {
  it("advances players and increments the round after the last player", () => {
    let run = startRun(createRun(null), 1_000).run;

    const second = advanceTurn(run, 2_000);
    run = second.run;
    expect(second.event).toMatchObject({
      type: "turn_advanced",
      fromPlayerId: "player-a",
      toPlayerId: "player-b",
      roundNumber: 1
    });

    const third = advanceTurn(run, 3_000);
    run = third.run;
    expect(third.event).toMatchObject({
      type: "turn_advanced",
      fromPlayerId: "player-b",
      toPlayerId: "player-c",
      roundNumber: 1
    });

    const nextRound = advanceTurn(run, 4_000);
    expect(nextRound.run.activeTurnIndex).toBe(0);
    expect(nextRound.run.roundNumber).toBe(2);
    expect(nextRound.event).toMatchObject({
      fromPlayerId: "player-c",
      toPlayerId: "player-a",
      roundNumber: 2
    });
  });

  it("does not advance turns while paused", () => {
    const started = startRun(createRun(null), 1_000);
    const paused = pauseRun(started.run, 2_000);

    expect(() => advanceTurn(paused.run, 3_000)).toThrow(
      "INVALID_RUN_TRANSITION:paused"
    );
  });

  it("requires a turn order before advancing", () => {
    const noTurnRun = createCompetitionRun(verifiedDefinition, {
      id: "no-turn-order",
      now: 1_000
    });
    const started = startRun(noTurnRun, 2_000);

    expect(() => advanceTurn(started.run, 3_000)).toThrow(
      "TURN_ORDER_NOT_CONFIGURED"
    );
  });
});
