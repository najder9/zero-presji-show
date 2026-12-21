import {
  canLaunchCompetition,
  type CompetitionCatalogItem
} from "@/lib/content/competition-catalog";
import type {
  CompetitionEngineEvent,
  CompetitionEngineEventDraft,
  CompetitionRun,
  CreateCompetitionRunInput,
  EngineTransition
} from "./types";

function assertValidTimestamp(timestamp: number): void {
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new Error("INVALID_TIMESTAMP");
  }
}

function assertRunCanTransition(run: CompetitionRun, allowed: string[]): void {
  if (!allowed.includes(run.status)) {
    throw new Error(`INVALID_RUN_TRANSITION:${run.status}`);
  }
}

function createNextRun(
  run: CompetitionRun,
  timestamp: number,
  patch: Partial<CompetitionRun>
): CompetitionRun {
  return {
    ...run,
    ...patch,
    revision: run.revision + 1,
    updatedAt: timestamp
  };
}

function transition(
  run: CompetitionRun,
  timestamp: number,
  patch: Partial<CompetitionRun>,
  event: CompetitionEngineEventDraft
): EngineTransition {
  const nextRun = createNextRun(run, timestamp, patch);
  return {
    run: nextRun,
    event: {
      ...event,
      runId: run.id,
      at: timestamp,
      revision: nextRun.revision
    } as CompetitionEngineEvent
  };
}

export function createCompetitionRun(
  definition: CompetitionCatalogItem,
  input: CreateCompetitionRunInput
): CompetitionRun {
  if (!canLaunchCompetition(definition)) {
    throw new Error("COMPETITION_RULES_NOT_VERIFIED");
  }

  if (!input.id.trim()) {
    throw new Error("INVALID_RUN_ID");
  }

  assertValidTimestamp(input.now);

  const timerDurationMs = input.timerDurationMs ?? null;
  if (
    timerDurationMs !== null &&
    (!Number.isSafeInteger(timerDurationMs) || timerDurationMs <= 0)
  ) {
    throw new Error("INVALID_TIMER_DURATION");
  }

  const turnOrder = [...(input.turnOrder ?? [])];
  if (turnOrder.some((playerId) => !playerId.trim())) {
    throw new Error("INVALID_TURN_ORDER");
  }
  if (new Set(turnOrder).size !== turnOrder.length) {
    throw new Error("DUPLICATE_PLAYER_IN_TURN_ORDER");
  }

  return {
    id: input.id,
    competitionKey: definition.key,
    rulesVersion: definition.rulesVersion!,
    implementationKey: definition.implementationKey!,
    status: "ready",
    phaseKey: input.phaseKey?.trim() || "main",
    phaseLabel: input.phaseLabel?.trim() || definition.title,
    roundNumber: 1,
    turnOrder,
    activeTurnIndex: turnOrder.length > 0 ? 0 : null,
    timerDurationMs,
    timerRemainingMs: timerDurationMs,
    timerStartedAt: null,
    revision: 0,
    createdAt: input.now,
    updatedAt: input.now
  };
}

export function getRemainingTimeMs(
  run: CompetitionRun,
  now: number
): number | null {
  assertValidTimestamp(now);

  if (run.timerDurationMs === null) return null;
  if (run.status !== "running" || run.timerStartedAt === null) {
    return run.timerRemainingMs;
  }

  const elapsed = Math.max(0, now - run.timerStartedAt);
  return Math.max(0, (run.timerRemainingMs ?? run.timerDurationMs) - elapsed);
}

export function startRun(
  run: CompetitionRun,
  now: number
): EngineTransition {
  assertValidTimestamp(now);
  assertRunCanTransition(run, ["ready"]);

  return transition(
    run,
    now,
    {
      status: "running",
      timerRemainingMs: run.timerDurationMs,
      timerStartedAt: run.timerDurationMs === null ? null : now
    },
    { type: "run_started", timerDurationMs: run.timerDurationMs }
  );
}

export function pauseRun(
  run: CompetitionRun,
  now: number
): EngineTransition {
  assertValidTimestamp(now);
  assertRunCanTransition(run, ["running"]);

  const remaining = getRemainingTimeMs(run, now);
  if (remaining !== null && remaining <= 0) {
    throw new Error("TIMER_EXPIRED");
  }

  return transition(
    run,
    now,
    {
      status: "paused",
      timerRemainingMs: remaining,
      timerStartedAt: null
    },
    { type: "run_paused", timerRemainingMs: remaining }
  );
}

export function resumeRun(
  run: CompetitionRun,
  now: number
): EngineTransition {
  assertValidTimestamp(now);
  assertRunCanTransition(run, ["paused"]);

  if (run.timerDurationMs !== null && (run.timerRemainingMs ?? 0) <= 0) {
    throw new Error("TIMER_EXPIRED");
  }

  return transition(
    run,
    now,
    {
      status: "running",
      timerStartedAt: run.timerDurationMs === null ? null : now
    },
    { type: "run_resumed", timerRemainingMs: run.timerRemainingMs }
  );
}

export function completeRun(
  run: CompetitionRun,
  now: number
): EngineTransition {
  assertValidTimestamp(now);
  assertRunCanTransition(run, ["running", "paused"]);

  const remaining = getRemainingTimeMs(run, now);

  return transition(
    run,
    now,
    {
      status: "completed",
      timerRemainingMs: remaining,
      timerStartedAt: null
    },
    { type: "run_completed", timerRemainingMs: remaining }
  );
}

export function abortRun(
  run: CompetitionRun,
  now: number,
  reason: string
): EngineTransition {
  assertValidTimestamp(now);
  assertRunCanTransition(run, ["ready", "running", "paused"]);

  const cleanReason = reason.trim();
  if (!cleanReason || cleanReason.length > 160) {
    throw new Error("INVALID_ABORT_REASON");
  }

  const remaining = getRemainingTimeMs(run, now);

  return transition(
    run,
    now,
    {
      status: "aborted",
      timerRemainingMs: remaining,
      timerStartedAt: null
    },
    { type: "run_aborted", reason: cleanReason }
  );
}

export function advanceTurn(
  run: CompetitionRun,
  now: number
): EngineTransition {
  assertValidTimestamp(now);
  assertRunCanTransition(run, ["running"]);

  if (run.turnOrder.length < 2 || run.activeTurnIndex === null) {
    throw new Error("TURN_ORDER_NOT_CONFIGURED");
  }

  const fromPlayerId = run.turnOrder[run.activeTurnIndex];
  const nextIndex = (run.activeTurnIndex + 1) % run.turnOrder.length;
  const toPlayerId = run.turnOrder[nextIndex];
  const roundNumber =
    nextIndex === 0 ? run.roundNumber + 1 : run.roundNumber;

  return transition(
    run,
    now,
    {
      activeTurnIndex: nextIndex,
      roundNumber
    },
    {
      type: "turn_advanced",
      fromPlayerId,
      toPlayerId,
      roundNumber
    }
  );
}
