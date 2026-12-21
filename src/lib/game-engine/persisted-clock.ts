export type PersistedClockSnapshot = {
  status: "ready" | "running" | "paused" | "completed" | "aborted";
  timer_duration_ms: number | null;
  timer_remaining_ms: number | null;
  timer_started_at: string | null;
};

export function getPersistedRemainingMs(
  run: PersistedClockSnapshot,
  now: number
): number | null {
  if (run.timer_duration_ms === null) return null;

  const storedRemaining = run.timer_remaining_ms ?? run.timer_duration_ms;
  if (run.status !== "running" || !run.timer_started_at) {
    return Math.max(0, storedRemaining);
  }

  const startedAt = Date.parse(run.timer_started_at);
  if (!Number.isFinite(startedAt)) return Math.max(0, storedRemaining);

  return Math.max(0, storedRemaining - Math.max(0, now - startedAt));
}

export function formatRemainingTime(milliseconds: number | null): string {
  if (milliseconds === null) return "BEZ LIMITU";
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
