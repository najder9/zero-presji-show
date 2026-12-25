import type {
  CreateRoomResult,
  JoinRoomResult,
  RoomConfiguration,
  RoomPlayer,
  RoomPublicState,
  RoomStatus
} from "@/lib/domain/room";
import type { HostMode, Team } from "@/lib/domain/lobby";
import { createClient } from "./client";

export async function createRoom(
  configuration: Partial<RoomConfiguration> = {}
): Promise<CreateRoomResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_room", {
    p_max_players: configuration.maxPlayers ?? 8,
    p_team_count: configuration.teamCount ?? 2,
    p_host_mode: configuration.hostMode ?? "human",
    p_host_persona: configuration.hostPersona ?? "showman"
  });

  if (error) throw error;
  return data as CreateRoomResult;
}

export async function joinRoom(
  pin: string,
  nickname: string
): Promise<JoinRoomResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("join_room", {
    p_pin: pin.trim().toUpperCase(),
    p_nickname: nickname.trim()
  });

  if (error) throw error;
  return data as JoinRoomResult;
}

export async function getRoomPublicState(
  roomId: string
): Promise<RoomPublicState> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("room_public_state")
    .select(
      "room_id,status,max_players,team_count,host_mode,host_persona,enabled_competitions,created_at,expires_at"
    )
    .eq("room_id", roomId)
    .single();

  if (error) throw error;
  return data as RoomPublicState;
}

export async function getRoomTeams(roomId: string): Promise<Team[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("teams")
    .select("id,name")
    .eq("room_id", roomId)
    .order("sort_order", { ascending: true });

  if (error) throw error;
  return (data ?? []) as Team[];
}

export async function getRoomRoster(roomId: string) {
  const [players, teams] = await Promise.all([
    getRoomPlayers(roomId),
    getRoomTeams(roomId)
  ]);

  return { players, teams };
}

export async function getRoomPlayers(roomId: string): Promise<RoomPlayer[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("room_players")
    .select("id,room_id,nickname,team_id,joined_at")
    .eq("room_id", roomId)
    .order("joined_at", { ascending: true });

  if (error) throw error;
  return (data ?? []) as RoomPlayer[];
}

export async function authorizeStudio(
  roomId: string,
  studioKey: string
): Promise<{ ok: boolean; code?: string; already_authorized?: boolean }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("authorize_studio", {
    p_room_id: roomId,
    p_studio_key: studioKey
  });

  if (error) throw error;
  return data as { ok: boolean; code?: string; already_authorized?: boolean };
}

export async function autoAssignRoomPlayers(roomId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("auto_assign_room_players", {
    p_room_id: roomId
  });

  if (error) throw error;
}

export async function assignPlayerTeam(
  roomId: string,
  playerId: string,
  teamId: string | null
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("assign_player_team", {
    p_room_id: roomId,
    p_player_id: playerId,
    p_team_id: teamId
  });

  if (error) throw error;
}

export async function updateRoomConfiguration(
  roomId: string,
  configuration: RoomConfiguration
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("update_room_configuration", {
    p_room_id: roomId,
    p_max_players: configuration.maxPlayers,
    p_team_count: configuration.teamCount,
    p_host_mode: configuration.hostMode,
    p_host_persona: configuration.hostPersona
  });

  if (error) throw error;
}

export async function setRoomCompetitions(roomId: string, competitionKeys: string[]): Promise<string[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("set_room_competitions", { p_room_id: roomId, p_competitions: competitionKeys });
  if (error) throw error;
  return (data ?? []) as string[];
}

export async function setRoomStatus(
  roomId: string,
  status: RoomStatus
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("set_room_status", {
    p_room_id: roomId,
    p_status: status
  });

  if (error) throw error;
}

export async function removeRoomPlayer(
  roomId: string,
  playerId: string,
  reason = "host_removed"
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("remove_room_player", {
    p_room_id: roomId,
    p_player_id: playerId,
    p_reason: reason
  });

  if (error) throw error;
}

export async function leaveRoom(roomId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("leave_room", {
    p_room_id: roomId
  });

  if (error) throw error;
}

export async function setPlayerPrivateState(
  roomId: string,
  playerId: string,
  privateKind: string,
  privatePayload: Record<string, unknown>
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("set_player_private_state", {
    p_room_id: roomId,
    p_player_id: playerId,
    p_private_kind: privateKind,
    p_private_payload: privatePayload
  });

  if (error) throw error;
}

export async function recordPublicEvent(
  roomId: string,
  eventType: string,
  publicPayload: Record<string, unknown>,
  actorPlayerId: string | null = null
): Promise<number> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("record_public_event", {
    p_room_id: roomId,
    p_event_type: eventType,
    p_public_payload: publicPayload,
    p_actor_player_id: actorPlayerId
  });

  if (error) throw error;
  return data as number;
}

export async function getServerClockOffsetMs(): Promise<number> {
  const requestStartedAt = Date.now();
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_server_time");
  const responseReceivedAt = Date.now();

  if (error) throw error;

  const serverTimeMs = Date.parse(String(data));
  if (!Number.isFinite(serverTimeMs)) {
    throw new Error("INVALID_SERVER_TIME");
  }

  const clientMidpoint = (requestStartedAt + responseReceivedAt) / 2;
  return serverTimeMs - clientMidpoint;
}

export type MerlinAIGenerationResult = {
  ok: true;
  recipient_nickname: string;
  generated_count: number;
};

export async function generateMerlinCard(
  roomId: string,
  playerId: string,
  turnId: string
): Promise<MerlinAIGenerationResult> {
  const response = await fetch("/api/merlin/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ roomId, playerId, turnId })
  });

  const result = await response.json() as {
    ok?: boolean;
    recipient_nickname?: string;
    generated_count?: number;
    error?: string;
  };

  if (!response.ok || !result.ok) {
    throw new Error(result.error ?? "Nie udało się wygenerować karty przez AI.");
  }

  return {
    ok: true,
    recipient_nickname: result.recipient_nickname ?? "Opisujący",
    generated_count: result.generated_count ?? 0
  };
}

export type MerlinTurnStatus = "ready" | "running" | "paused" | "completed" | "aborted";

export type PersistedMerlinTurn = {
  id: string;
  room_id: string;
  team_id: string;
  describer_player_id: string | null;
  describer_nickname: string;
  guesser_player_id: string | null;
  guesser_nickname: string;
  status: MerlinTurnStatus;
  timer_duration_ms: number;
  timer_remaining_ms: number;
  timer_started_at: string | null;
  current_card_id: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type MerlinTurnAction = "start" | "pause" | "resume" | "complete" | "abort";
export type MerlinCardOutcome = "correct" | "foul" | "skip";

export async function getActiveMerlinTurn(roomId: string): Promise<PersistedMerlinTurn | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("merlin_turns")
    .select("id,room_id,team_id,describer_player_id,describer_nickname,guesser_player_id,guesser_nickname,status,timer_duration_ms,timer_remaining_ms,timer_started_at,current_card_id,revision,created_at,updated_at")
    .eq("room_id", roomId)
    .in("status", ["ready", "running", "paused"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as PersistedMerlinTurn | null;
}

export async function createMerlinTurn(
  roomId: string,
  teamId: string,
  describerPlayerId: string,
  guesserPlayerId: string,
  timerDurationMs = 60_000
): Promise<{ ok: true; turn_id: string; status: "ready"; revision: 0; timer_duration_ms: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_merlin_turn", {
    p_room_id: roomId,
    p_team_id: teamId,
    p_describer_player_id: describerPlayerId,
    p_guesser_player_id: guesserPlayerId,
    p_timer_duration_ms: timerDurationMs
  });

  if (error) throw error;
  return data as { ok: true; turn_id: string; status: "ready"; revision: 0; timer_duration_ms: number };
}

export async function transitionMerlinTurn(
  turnId: string,
  action: MerlinTurnAction,
  expectedRevision: number,
  reason?: string
): Promise<{ ok: true; turn_id: string; status: MerlinTurnStatus; revision: number; timer_remaining_ms: number; timer_started_at: string | null }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("transition_merlin_turn", {
    p_turn_id: turnId,
    p_action: action,
    p_expected_revision: expectedRevision,
    p_reason: reason ?? null
  });

  if (error) throw error;
  return data as { ok: true; turn_id: string; status: MerlinTurnStatus; revision: number; timer_remaining_ms: number; timer_started_at: string | null };
}

export async function resolveMerlinCard(
  turnId: string,
  expectedRevision: number,
  outcome: MerlinCardOutcome
): Promise<{ ok: true; turn_id: string; outcome: MerlinCardOutcome; delta: number; score: number; revision: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("resolve_merlin_current_card", {
    p_turn_id: turnId,
    p_expected_revision: expectedRevision,
    p_outcome: outcome
  });

  if (error) throw error;
  return data as { ok: true; turn_id: string; outcome: MerlinCardOutcome; delta: number; score: number; revision: number };
}

export type MerlinCardDealResult = {
  ok: true;
  recipient_player_id: string;
  recipient_nickname: string;
  cycle_number: number;
  cards_remaining: number;
  total_cards: number;
};

export async function dealMerlinCard(
  roomId: string,
  playerId: string
): Promise<MerlinCardDealResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("deal_merlin_card", {
    p_room_id: roomId,
    p_player_id: playerId
  });

  if (error) throw error;
  return data as MerlinCardDealResult;
}

export type LaunchableCompetitionDefinition = {
  key: string;
  title: string;
  rules_version: string;
  implementation_key: string;
  verification_reference: string;
  verified_at: string;
};

export async function getLaunchableCompetitions(
  roomId: string
): Promise<LaunchableCompetitionDefinition[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("list_launchable_competitions", {
    p_room_id: roomId
  });

  if (error) throw error;
  return (data ?? []) as LaunchableCompetitionDefinition[];
}

export type PersistedCompetitionRun = {
  id: string;
  room_id: string;
  competition_key: string;
  rules_version: string;
  implementation_key: string;
  status: "ready" | "running" | "paused" | "completed" | "aborted";
  phase_key: string;
  phase_label: string;
  round_number: number;
  turn_order: string[];
  active_turn_index: number | null;
  timer_duration_ms: number | null;
  timer_remaining_ms: number | null;
  timer_started_at: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type CompetitionRunAction =
  | "start"
  | "pause"
  | "resume"
  | "complete"
  | "abort"
  | "advance_turn";

export type PersistedCompetitionRunResult = {
  ok: true;
  run_id: string;
  status: PersistedCompetitionRun["status"];
  revision: number;
  round_number?: number;
  active_turn_index?: number | null;
  timer_remaining_ms?: number | null;
  event_id: number;
};

export async function createPersistedCompetitionRun(
  roomId: string,
  competitionKey: string,
  turnOrder: string[] = [],
  timerDurationMs: number | null = null,
  phaseKey = "main"
): Promise<{ ok: true; run_id: string; status: "ready"; revision: 0; event_id: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_competition_run", {
    p_room_id: roomId,
    p_competition_key: competitionKey,
    p_turn_order: turnOrder,
    p_timer_duration_ms: timerDurationMs,
    p_phase_key: phaseKey
  });

  if (error) throw error;
  return data as {
    ok: true;
    run_id: string;
    status: "ready";
    revision: 0;
    event_id: number;
  };
}

export async function transitionPersistedCompetitionRun(
  runId: string,
  action: CompetitionRunAction,
  expectedRevision: number,
  reason?: string
): Promise<PersistedCompetitionRunResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("transition_competition_run", {
    p_run_id: runId,
    p_action: action,
    p_expected_revision: expectedRevision,
    p_reason: reason ?? null
  });

  if (error) throw error;
  return data as PersistedCompetitionRunResult;
}

export async function getActiveCompetitionRun(
  roomId: string
): Promise<PersistedCompetitionRun | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("competition_runs")
    .select(
      "id,room_id,competition_key,rules_version,implementation_key,status,phase_key,phase_label,round_number,turn_order,active_turn_index,timer_duration_ms,timer_remaining_ms,timer_started_at,revision,created_at,updated_at"
    )
    .eq("room_id", roomId)
    .in("status", ["ready", "running", "paused"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as PersistedCompetitionRun | null;
}

export type PersistedNerdRound = {
  id: string;
  room_id: string;
  team_one_id: string;
  team_two_id: string;
  question: string;
  remaining_ms_one: number;
  remaining_ms_two: number;
  active_team_index: 0 | 1;
  accepted_answers: string[];
  attempt_count: number;
  status: "running" | "completed" | "aborted";
  winner_team_id: string | null;
  turn_started_at: string;
  revision: number;
  created_at: string;
  completed_at: string | null;
};

export async function getActiveNerdRound(roomId: string): Promise<PersistedNerdRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_nerd_round", { p_room_id: roomId });
  if (error) throw error;
  return data as PersistedNerdRound | null;
}

export async function createNerdRound(roomId: string, teamOneId: string, teamTwoId: string, question: string): Promise<PersistedNerdRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_nerd_round", {
    p_room_id: roomId, p_team_one_id: teamOneId, p_team_two_id: teamTwoId, p_question: question
  });
  if (error) throw error;
  return data as PersistedNerdRound;
}

export async function submitPersistedNerdAnswer(
  roundId: string, expectedRevision: number, answer: string, isCorrect: boolean
): Promise<{
  accepted: boolean; duplicate: boolean; expired: boolean; active_team_index: 0 | 1;
  attempt_count: number; remaining_ms_one: number; remaining_ms_two: number;
  accepted_answers: string[]; status: "running" | "completed"; turn_started_at: string; revision: number;
}> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_nerd_answer", {
    p_round_id: roundId, p_expected_revision: expectedRevision, p_answer: answer, p_is_correct: isCorrect
  });
  if (error) throw error;
  return data as {
    accepted: boolean; duplicate: boolean; expired: boolean; active_team_index: 0 | 1;
    attempt_count: number; remaining_ms_one: number; remaining_ms_two: number;
    accepted_answers: string[]; status: "running" | "completed"; turn_started_at: string; revision: number;
  };
}

export async function expirePersistedNerdRound(
  roundId: string, expectedRevision: number
): Promise<{ status: "completed"; winner_team_id: string; revision: number; attempt_count: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("expire_nerd_round", {
    p_round_id: roundId, p_expected_revision: expectedRevision
  });
  if (error) throw error;
  return data as { status: "completed"; winner_team_id: string; revision: number; attempt_count: number };
}

export type PersistedRevolverRound = {
  id: string;
  room_id: string;
  team_one_id: string;
  team_two_id: string;
  clue_giver_one_id: string;
  clue_giver_two_id: string;
  secret_word: string;
  active_team_index: 0 | 1;
  attempt_count: number;
  status: "running" | "completed" | "aborted";
  winner_team_id: string | null;
  revision: number;
  created_at: string;
  completed_at: string | null;
};

export async function getActiveRevolverRound(roomId: string): Promise<PersistedRevolverRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_revolver_round", { p_room_id: roomId });
  if (error) throw error;
  return data as PersistedRevolverRound | null;
}

export async function createPersistedRevolverRound(
  roomId: string,
  input: { teamOneId: string; teamTwoId: string; clueGiverOneId: string; clueGiverTwoId: string; secretWord: string }
): Promise<PersistedRevolverRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_revolver_round", {
    p_room_id: roomId, p_team_one_id: input.teamOneId, p_team_two_id: input.teamTwoId,
    p_clue_giver_one_id: input.clueGiverOneId, p_clue_giver_two_id: input.clueGiverTwoId,
    p_secret_word: input.secretWord
  });
  if (error) throw error;
  return data as PersistedRevolverRound;
}

export async function submitPersistedRevolverGuess(
  roundId: string, expectedRevision: number, guess: string
): Promise<{ correct: boolean; active_team_index: 0 | 1; attempt_count: number; status: "running" | "completed"; winner_team_id: string | null; revision: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_revolver_guess", {
    p_round_id: roundId, p_expected_revision: expectedRevision, p_guess: guess
  });
  if (error) throw error;
  return data as { correct: boolean; active_team_index: 0 | 1; attempt_count: number; status: "running" | "completed"; winner_team_id: string | null; revision: number };
}

export type PersistedUstaUstaRound = {
  id: string;
  room_id: string;
  team_id: string;
  guesser_player_id: string;
  mouther_player_id: string;
  prompt: string;
  words: string[];
  guessed_word_indexes: number[];
  duration_ms: number;
  started_at: string;
  status: "running" | "completed" | "aborted";
  revision: number;
  completed_at: string | null;
};

export async function getActiveUstaUstaRound(roomId: string): Promise<PersistedUstaUstaRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_usta_usta_round", { p_room_id: roomId });
  if (error) throw error;
  return data as PersistedUstaUstaRound | null;
}

export async function createUstaUstaRound(
  roomId: string,
  input: { teamId: string; guesserPlayerId: string; moutherPlayerId: string; prompt: string; words: string[] }
): Promise<PersistedUstaUstaRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_usta_usta_round", {
    p_room_id: roomId,
    p_team_id: input.teamId,
    p_guesser_player_id: input.guesserPlayerId,
    p_mouther_player_id: input.moutherPlayerId,
    p_prompt: input.prompt,
    p_words: input.words
  });
  if (error) throw error;
  return data as PersistedUstaUstaRound;
}

export async function submitPersistedUstaUstaGuess(
  roundId: string, expectedRevision: number, guess: string
): Promise<{ accepted: boolean; score_delta: 0 | 1; expired: boolean; revision: number; score?: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_usta_usta_guess", {
    p_round_id: roundId, p_expected_revision: expectedRevision, p_guess: guess
  });
  if (error) throw error;
  return data as { accepted: boolean; score_delta: 0 | 1; expired: boolean; revision: number; score?: number };
}

export async function completePersistedUstaUstaRound(
  roundId: string, expectedRevision: number
): Promise<{ status: "completed"; revision: number; score: number; total_words: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("complete_usta_usta_round", {
    p_round_id: roundId, p_expected_revision: expectedRevision
  });
  if (error) throw error;
  return data as { status: "completed"; revision: number; score: number; total_words: number };
}

export type RoomEvent = {
  id: number;
  event_type: string;
  public_payload: Record<string, unknown>;
  created_at: string;
};

export async function getRecentRoomEvents(
  roomId: string,
  limit = 20
): Promise<RoomEvent[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("game_events")
    .select("id,event_type,public_payload,created_at")
    .eq("room_id", roomId)
    .order("id", { ascending: false })
    .limit(Math.min(50, Math.max(1, limit)));

  if (error) throw error;
  return (data ?? []) as RoomEvent[];
}

export type TeamScore = {
  room_id: string;
  team_id: string;
  score: number;
  updated_at: string;
};

export type ScoreEvent = {
  id: number;
  event_type: string;
  public_payload: {
    team_id?: string;
    delta?: number;
    reason?: string;
    reverses_event_id?: number | null;
  };
  created_at: string;
};

export async function getRoomScores(roomId: string): Promise<TeamScore[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("game_scores")
    .select("room_id,team_id,score,updated_at")
    .eq("room_id", roomId)
    .order("team_id", { ascending: true });

  if (error) throw error;
  return (data ?? []) as TeamScore[];
}

export async function getRecentScoreEvents(
  roomId: string,
  limit = 10
): Promise<ScoreEvent[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("game_events")
    .select("id,event_type,public_payload,created_at")
    .eq("room_id", roomId)
    .eq("event_type", "score_adjusted")
    .order("id", { ascending: false })
    .limit(Math.min(25, Math.max(1, limit)));

  if (error) throw error;
  return (data ?? []) as ScoreEvent[];
}

export async function adjustTeamScore(
  roomId: string,
  teamId: string,
  delta: number,
  reason: string,
  reversesEventId: number | null = null
): Promise<number> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("adjust_team_score", {
    p_room_id: roomId,
    p_team_id: teamId,
    p_delta: delta,
    p_reason: reason,
    p_reverses_event_id: reversesEventId
  });

  if (error) throw error;
  return Number(data);
}

export type PrivatePlayerState = {
  player_id: string;
  private_kind: string;
  private_payload: Record<string, unknown>;
  updated_at: string;
};

/**
 * RLS allows a player to read only their own private state.
 * The room host can read any private state in their room.
 */
export async function getPrivatePlayerState(
  playerId: string
): Promise<PrivatePlayerState | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("private_player_state")
    .select("player_id,private_kind,private_payload,updated_at")
    .eq("player_id", playerId)
    .maybeSingle();

  if (error) throw error;
  return data as PrivatePlayerState | null;
}

export function subscribeToPrivatePlayerState(
  playerId: string,
  onChange: () => void
): () => void {
  const supabase = createClient();
  const channel = supabase
    .channel(`private-player:${playerId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "private_player_state",
        filter: `player_id=eq.${playerId}`
      },
      onChange
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export function subscribeToRoom(
  roomId: string,
  onChange: () => void
): () => void {
  const supabase = createClient();
  const channel = supabase
    .channel(`room:${roomId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "room_public_state",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "room_players",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "teams",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "game_scores",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "competition_runs",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "merlin_turns",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "game_events",
        filter: `room_id=eq.${roomId}`
      },
      onChange
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function getHostMode(roomId: string): Promise<HostMode> {
  const state = await getRoomPublicState(roomId);
  return state.host_mode;
}

export type PersistedBombaRound = {
  id: string;
  room_id: string;
  team_one_id: string;
  team_two_id: string;
  describer_one_id: string;
  guesser_one_id: string;
  describer_two_id: string;
  guesser_two_id: string;
  score_one_at_start: number;
  score_two_at_start: number;
  duration_ms: number;
  remaining_ms_one: number;
  remaining_ms_two: number;
  active_turn_started_at: string;
  used_prompts: string[];
  started_at: string;
  active_team_index: 0 | 1;
  current_prompt: string;
  prompts_used: number;
  attempt_count: number;
  status: "running" | "completed" | "aborted";
  winner_team_id: string | null;
  revision: number;
  created_at: string;
  completed_at: string | null;
};

export async function createBombaRound(
  roomId: string,
  teamOneId: string,
  teamTwoId: string,
  startingTeamIndex: 0 | 1,
  describerOneId: string,
  guesserOneId: string,
  describerTwoId: string,
  guesserTwoId: string,
  firstPrompt: string
): Promise<PersistedBombaRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_bomba_round", {
    p_room_id: roomId,
    p_team_one_id: teamOneId,
    p_team_two_id: teamTwoId,
    p_starting_team_index: startingTeamIndex,
    p_describer_one_id: describerOneId,
    p_guesser_one_id: guesserOneId,
    p_describer_two_id: describerTwoId,
    p_guesser_two_id: guesserTwoId,
    p_first_prompt: firstPrompt
  });
  if (error) throw error;
  return data as PersistedBombaRound;
}

export async function getActiveBombaRound(roomId: string): Promise<PersistedBombaRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_bomba_round", {
    p_room_id: roomId
  });
  if (error) throw error;
  return data as PersistedBombaRound | null;
}

export async function submitBombaAnswer(
  roundId: string,
  expectedRevision: number,
  isCorrect: boolean,
  nextPrompt?: string
): Promise<{
  expired: boolean;
  accepted?: boolean;
  active_team_index?: 0 | 1;
  prompts_used?: number;
  attempt_count?: number;
  status?: PersistedBombaRound["status"];
  revision: number;
  current_prompt?: string;
  winner_team_id?: string | null;
  remaining_ms_one?: number;
  remaining_ms_two?: number;
  active_turn_started_at?: string;
  used_prompts?: string[];
  describer_one_id?: string;
  describer_two_id?: string;
}> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_bomba_answer", {
    p_round_id: roundId,
    p_expected_revision: expectedRevision,
    p_is_correct: isCorrect,
    p_next_prompt: nextPrompt ?? null
  });
  if (error) throw error;
  return data as {
    expired: boolean;
    accepted?: boolean;
    active_team_index?: 0 | 1;
    prompts_used?: number;
    attempt_count?: number;
    status?: PersistedBombaRound["status"];
    revision: number;
    current_prompt?: string;
    winner_team_id?: string | null;
    remaining_ms_one?: number;
    remaining_ms_two?: number;
    active_turn_started_at?: string;
    used_prompts?: string[];
    describer_one_id?: string;
    describer_two_id?: string;
  };
}

export async function expireBombaRound(
  roundId: string,
  expectedRevision: number
): Promise<{ status: "completed"; winner_team_id: string; revision: number; attempt_count: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("expire_bomba_round", {
    p_round_id: roundId,
    p_expected_revision: expectedRevision
  });
  if (error) throw error;
  return data as { status: "completed"; winner_team_id: string; revision: number; attempt_count: number };
}

export type PersistedGraNaPRound = {
  id: string;
  room_id: string;
  team_id: string;
  clue_giver_id: string;
  target_word: string;
  duration_ms: number;
  started_at: string;
  correct_count: number;
  forfeited_count: number;
  attempt_count: number;
  status: "running" | "completed" | "aborted";
  revision: number;
  created_at: string;
  completed_at: string | null;
};

export async function createGraNaPRound(
  roomId: string, teamId: string, clueGiverId: string, targetWord: string
): Promise<PersistedGraNaPRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_gra_na_p_round", {
    p_room_id: roomId, p_team_id: teamId, p_clue_giver_id: clueGiverId, p_target_word: targetWord
  });
  if (error) throw error;
  return data as PersistedGraNaPRound;
}

export async function getActiveGraNaPRound(roomId: string): Promise<PersistedGraNaPRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_gra_na_p_round", { p_room_id: roomId });
  if (error) throw error;
  return data as PersistedGraNaPRound | null;
}

export async function submitGraNaPEvent(
  roundId: string, expectedRevision: number, eventType: "correct" | "forfeit", nextTarget: string
): Promise<{
  expired: boolean;
  event_type?: "correct" | "forfeit";
  target_word?: string;
  correct_count?: number;
  forfeited_count?: number;
  attempt_count?: number;
  revision: number;
}> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_gra_na_p_event", {
    p_round_id: roundId, p_expected_revision: expectedRevision,
    p_event_type: eventType, p_next_target: nextTarget
  });
  if (error) throw error;
  return data as {
    expired: boolean;
    event_type?: "correct" | "forfeit";
    target_word?: string;
    correct_count?: number;
    forfeited_count?: number;
    attempt_count?: number;
    revision: number;
  };
}

export async function expireGraNaPRound(
  roundId: string, expectedRevision: number
): Promise<{ status: "completed"; correct_count: number; forfeited_count: number; revision: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("expire_gra_na_p_round", {
    p_round_id: roundId, p_expected_revision: expectedRevision
  });
  if (error) throw error;
  return data as { status: "completed"; correct_count: number; forfeited_count: number; revision: number };
}


export type PersistedCichoTamRound = {
  id: string; room_id: string; team_id: string; actor_player_id: string; target_text: string;
  duration_ms: number; started_at: string; correct_count: number; attempt_count: number;
  status: "running" | "completed" | "aborted"; revision: number; created_at: string; completed_at: string | null;
};
export async function createCichoTamRound(roomId: string, teamId: string, actorPlayerId: string, targetText: string): Promise<PersistedCichoTamRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_cicho_tam_round", { p_room_id: roomId, p_team_id: teamId, p_actor_player_id: actorPlayerId, p_target_text: targetText });
  if (error) throw error; return data as PersistedCichoTamRound;
}
export async function getActiveCichoTamRound(roomId: string): Promise<PersistedCichoTamRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_cicho_tam_round", { p_room_id: roomId });
  if (error) throw error; return data as PersistedCichoTamRound | null;
}
export async function submitCichoTamCorrect(roundId: string, expectedRevision: number, nextTarget: string): Promise<{ expired: boolean; target_text?: string; correct_count?: number; attempt_count?: number; revision: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_cicho_tam_correct", { p_round_id: roundId, p_expected_revision: expectedRevision, p_next_target: nextTarget });
  if (error) throw error; return data as { expired: boolean; target_text?: string; correct_count?: number; attempt_count?: number; revision: number };
}
export async function expireCichoTamRound(roundId: string, expectedRevision: number): Promise<{ status: "completed"; correct_count: number; revision: number }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("expire_cicho_tam_round", { p_round_id: roundId, p_expected_revision: expectedRevision });
  if (error) throw error; return data as { status: "completed"; correct_count: number; revision: number };
}


export type PersistedSzpiegRound = {
  id: string;
  room_id: string;
  round_number: number;
  player_ids: string[];
  spy_player_id: string;
  location: string;
  status: "running" | "completed" | "aborted";
  created_at: string;
  completed_at: string | null;
  identification_min_questions: number;
  question_count: number;
  winner_team_id: string | null;
  outcome: "spy_identified" | "spy_guess_correct" | "spy_identification_wrong" | "spy_guess_wrong" | null;
};

export async function createSzpiegRound(roomId: string, location: string, identificationMinQuestions = 5): Promise<PersistedSzpiegRound> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_szpieg_round", {
    p_room_id: roomId, p_location: location, p_identification_min_questions: identificationMinQuestions
  });
  if (error) throw error;
  return data as PersistedSzpiegRound;
}

export async function getActiveSzpiegRound(roomId: string): Promise<PersistedSzpiegRound | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_active_szpieg_round", { p_room_id: roomId });
  if (error) throw error;
  return data as PersistedSzpiegRound | null;
}

export async function completeSzpiegRound(roundId: string): Promise<{ id: string; round_number: number; status: "completed"; completed_at: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("complete_szpieg_round", { p_round_id: roundId });
  if (error) throw error;
  return data as { id: string; round_number: number; status: "completed"; completed_at: string };
}


export type SzpiegResolutionResult = {
  id: string;
  round_number: number;
  status: "completed";
  winner_team_id: string;
  loser_team_id: string;
  outcome: "spy_identified" | "spy_guess_correct" | "spy_identification_wrong" | "spy_guess_wrong";
  correct: boolean;
  points_awarded: 5;
  score_event_id: number;
  spy_player_id: string;
  location: string;
};

export async function resolveSzpiegAttempt(input: {
  roundId: string;
  attemptType: "spy_guess" | "spy_identification";
  actorPlayerId: string;
  guess?: string;
  targetPlayerId?: string;
}): Promise<SzpiegResolutionResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("resolve_szpieg_attempt", {
    p_round_id: input.roundId,
    p_attempt_type: input.attemptType,
    p_actor_player_id: input.actorPlayerId,
    p_guess: input.guess ?? null,
    p_target_player_id: input.targetPlayerId ?? null
  });
  if (error) throw error;
  return data as SzpiegResolutionResult;
}

export type SzpiegActivityType = "question" | "answer";

export async function recordSzpiegActivity(input: {
  roundId: string;
  actionType: SzpiegActivityType;
  actorPlayerId?: string | null;
  content: string;
}): Promise<{ round_number: number; action_type: SzpiegActivityType; actor_player_id: string | null; actor_nickname: string | null; content: string; created_at: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("record_szpieg_activity", {
    p_round_id: input.roundId,
    p_action_type: input.actionType,
    p_actor_player_id: input.actorPlayerId ?? null,
    p_content: input.content
  });
  if (error) throw error;
  return data as { round_number: number; action_type: SzpiegActivityType; actor_player_id: string | null; actor_nickname: string | null; content: string; created_at: string };
}
