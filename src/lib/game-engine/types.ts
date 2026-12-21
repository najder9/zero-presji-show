export type CompetitionRunStatus =
  | "ready"
  | "running"
  | "paused"
  | "completed"
  | "aborted";

export type CompetitionRun = {
  id: string;
  competitionKey: string;
  rulesVersion: string;
  implementationKey: string;
  status: CompetitionRunStatus;
  phaseKey: string;
  phaseLabel: string;
  roundNumber: number;
  turnOrder: string[];
  activeTurnIndex: number | null;
  timerDurationMs: number | null;
  timerRemainingMs: number | null;
  timerStartedAt: number | null;
  revision: number;
  createdAt: number;
  updatedAt: number;
};

export type CompetitionEngineEvent =
  | {
      type: "run_started";
      runId: string;
      at: number;
      revision: number;
      timerDurationMs: number | null;
    }
  | {
      type: "run_paused";
      runId: string;
      at: number;
      revision: number;
      timerRemainingMs: number | null;
    }
  | {
      type: "run_resumed";
      runId: string;
      at: number;
      revision: number;
      timerRemainingMs: number | null;
    }
  | {
      type: "run_completed";
      runId: string;
      at: number;
      revision: number;
      timerRemainingMs: number | null;
    }
  | {
      type: "run_aborted";
      runId: string;
      at: number;
      revision: number;
      reason: string;
    }
  | {
      type: "turn_advanced";
      runId: string;
      at: number;
      revision: number;
      fromPlayerId: string;
      toPlayerId: string;
      roundNumber: number;
    };

export type CompetitionEngineEventDraft =
  | { type: "run_started"; timerDurationMs: number | null }
  | { type: "run_paused"; timerRemainingMs: number | null }
  | { type: "run_resumed"; timerRemainingMs: number | null }
  | { type: "run_completed"; timerRemainingMs: number | null }
  | { type: "run_aborted"; reason: string }
  | {
      type: "turn_advanced";
      fromPlayerId: string;
      toPlayerId: string;
      roundNumber: number;
    };

export type EngineTransition = {
  run: CompetitionRun;
  event: CompetitionEngineEvent;
};

export type CreateCompetitionRunInput = {
  id: string;
  phaseKey?: string;
  phaseLabel?: string;
  turnOrder?: string[];
  timerDurationMs?: number | null;
  now: number;
};
