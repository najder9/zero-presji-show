import { describe, expect, it } from "vitest";
import {
  formatRemainingTime,
  getPersistedRemainingMs
} from "./persisted-clock";

describe("persisted timer display", () => {
  it("counts down from the database start timestamp", () => {
    const run = {
      status: "running" as const,
      timer_duration_ms: 60_000,
      timer_remaining_ms: 60_000,
      timer_started_at: "2026-12-21T12:00:00.000Z"
    };

    expect(getPersistedRemainingMs(run, Date.parse("2026-12-21T12:00:15.000Z"))).toBe(45_000);
    expect(formatRemainingTime(45_000)).toBe("00:45");
  });

  it("preserves remaining time while paused", () => {
    const run = {
      status: "paused" as const,
      timer_duration_ms: 60_000,
      timer_remaining_ms: 31_250,
      timer_started_at: null
    };

    expect(getPersistedRemainingMs(run, Date.now())).toBe(31_250);
    expect(formatRemainingTime(31_250)).toBe("00:32");
  });

  it("never displays a negative time after expiry", () => {
    const run = {
      status: "running" as const,
      timer_duration_ms: 10_000,
      timer_remaining_ms: 10_000,
      timer_started_at: "2026-12-21T12:00:00.000Z"
    };

    expect(getPersistedRemainingMs(run, Date.parse("2026-12-21T12:01:00.000Z"))).toBe(0);
    expect(formatRemainingTime(0)).toBe("00:00");
  });

  it("marks runs without a timer as unlimited", () => {
    expect(
      getPersistedRemainingMs({
        status: "running",
        timer_duration_ms: null,
        timer_remaining_ms: null,
        timer_started_at: null
      }, Date.now())
    ).toBeNull();
    expect(formatRemainingTime(null)).toBe("BEZ LIMITU");
  });
});
