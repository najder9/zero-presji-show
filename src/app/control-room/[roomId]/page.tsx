"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { competitionCatalog } from "@/lib/content/competition-catalog";
import { QRCodeSVG } from "qrcode.react";
import type { RoomPlayer, RoomPublicState } from "@/lib/domain/room";
import type { HostMode, HostPersona, Team } from "@/lib/domain/lobby";
import {
  adjustTeamScore,
  generateMerlinCard as generateMerlinCardForPlayer,
  createMerlinTurn,
  getActiveMerlinTurn,
  getActiveUstaUstaRound,
  getActiveRevolverRound,
  getActiveNerdRound,
  getActiveBombaRound,
  getActiveGraNaPRound,
  createGraNaPRound,
  getActiveCichoTamRound,
  getActiveSzpiegRound,
  createSzpiegRound as createPersistedSzpiegRound,
  completeSzpiegRound,
  recordSzpiegActivity,
  resolveSzpiegAttempt,
  createCichoTamRound,
  submitCichoTamCorrect,
  expireCichoTamRound,
  submitGraNaPEvent,
  expireGraNaPRound,
  createBombaRound,
  submitBombaAnswer,
  expireBombaRound,
  createNerdRound,
  submitPersistedNerdAnswer,
  expirePersistedNerdRound,
  createPersistedRevolverRound,
  submitPersistedRevolverGuess,
  createUstaUstaRound as createPersistedUstaUstaRound,
  submitPersistedUstaUstaGuess,
  completePersistedUstaUstaRound,
  resolveMerlinCard,
  transitionMerlinTurn,
  assignPlayerTeam,
  autoAssignRoomPlayers,
  getActiveCompetitionRun,
  getLaunchableCompetitions,
  getServerClockOffsetMs,
  getRecentRoomEvents,
  getRecentScoreEvents,
  getRoomPublicState,
  getRoomRoster,
  getRoomScores,
  removeRoomPlayer,
  recordPublicEvent,
  setRoomStatus,
  setRoomCompetitions,
  setPlayerPrivateState,
  subscribeToRoom,
  transitionPersistedCompetitionRun,
  updateRoomConfiguration,
  type CompetitionRunAction,
  type PersistedMerlinTurn,
  type PersistedUstaUstaRound,
  type PersistedRevolverRound,
  type PersistedNerdRound,
  type PersistedBombaRound,
  type PersistedGraNaPRound,
  type PersistedCichoTamRound,
  type PersistedSzpiegRound,
  type MerlinCardOutcome,
  type MerlinTurnAction,
  type LaunchableCompetitionDefinition,
  type PersistedCompetitionRun,
  type RoomEvent,
  type ScoreEvent,
  type TeamScore
} from "@/lib/supabase/room-api";
import { ensureAnonymousSession } from "@/lib/supabase/auth";
import { formatRemainingTime, getPersistedRemainingMs } from "@/lib/game-engine/persisted-clock";
import { createUstaUstaRound, createUstaUstaPrivateAssignments, getUstaUstaRemainingMs, createRevolverRound, createBombaPrivateAssignments, getNerdClockRemainingMs, getBombaRemainingMs, resolveGraNaPClue, getGraNaPRemainingMs, createSzpiegPrivateAssignments, type SzpiegRound, type GraNaPTimedRound, type UstaUstaTimedRound, type NerdClockState } from "@/lib/game-engine/competition-rules";

const EVENT_LABELS: Record<string, string> = {
  player_joined: "Gracz dołączył",
  player_removed: "Gracz usunięty",
  player_left: "Gracz opuścił pokój",
  player_team_changed: "Zmiana drużyny",
  room_status_changed: "Zmiana statusu",
  room_configuration_changed: "Zmiana konfiguracji",
  score_adjusted: "Korekta wyniku",
  competition_run_created: "Konkurencja przygotowana",
  merlin_card_dealt: "Wylosowano kartę Merlin, Monro",
  merlin_ai_card_generated: "AI wygenerowało kartę Merlin, Monro",
  usta_usta_word_guessed: "Odgadnięto słowo Usta Usta",
  usta_usta_round_completed: "Zakończono rundę Usta Usta",
  usta_usta_round_prepared: "Przygotowano rundę Usta Usta",
  revolver_round_prepared: "Przygotowano rundę Rewolwer",
  revolver_attempt_missed: "Nieodgadnięte hasło Rewolwer",
  revolver_round_completed: "Zakończono rundę Rewolwer",
  nerd_round_prepared: "Przygotowano Gra Nerda",
  nerd_answer_resolved: "Rozliczono odpowiedź Gra Nerda",
  nerd_round_completed: "Zakończono Gra Nerda",
  bomba_round_prepared: "Przygotowano finał Bomba",
  bomba_passed: "Bomba przekazana",
  bomba_wrong_answer: "Błędna odpowiedź Bomba",
  bomba_round_completed: "Zakończono finał Bomba",
  gra_na_p_round_prepared: "Przygotowano Gra na P",
  gra_na_p_correct: "Zaliczone hasło Gra na P",
  gra_na_p_forfeited: "Hasło utracone — Gra na P",
  gra_na_p_round_completed: "Zakończono turę Gra na P",
  cicho_tam_round_prepared: "Przygotowano rundę Cicho tam",
  cicho_tam_correct: "Zaliczone hasło Cicho tam",
  cicho_tam_round_completed: "Zakończono rundę Cicho tam",
  szpieg_round_prepared: "Rozdano role Szpieg",
  szpieg_round_completed: "Zakończono rozdanie Szpieg",
  run_started: "Konkurencja rozpoczęta",
  run_paused: "Pauza konkurencji",
  run_resumed: "Wznowiono konkurencję",
  run_completed: "Konkurencja zakończona",
  run_aborted: "Konkurencja przerwana",
  turn_advanced: "Zmiana tury"
};

type UstaUstaLiveState = UstaUstaTimedRound & { id: string; revision: number };
type RevolverLiveState = PersistedRevolverRound;
type NerdLiveState = PersistedNerdRound & { clock: NerdClockState };
type BombaLiveState = PersistedBombaRound;
type GraNaPLiveState = PersistedGraNaPRound;
type CichoTamLiveState = PersistedCichoTamRound;

function mapPersistedNerdRound(value: PersistedNerdRound): NerdLiveState {
  return {
    ...value,
    clock: {
      teamIds: [value.team_one_id, value.team_two_id],
      remainingMs: [value.remaining_ms_one, value.remaining_ms_two],
      activeTeamIndex: value.active_team_index,
      acceptedAnswers: value.accepted_answers,
      status: value.status === "running" ? "running" : "completed",
      winnerTeamId: value.winner_team_id,
      turnStartedAt: Date.parse(value.turn_started_at)
    }
  };
}


function mapPersistedRevolverRound(value: PersistedRevolverRound): RevolverLiveState {
  return value;
}


function mapPersistedUstaUstaRound(value: PersistedUstaUstaRound): UstaUstaLiveState {
  return {
    id: value.id,
    revision: value.revision,
    round: {
      teamId: value.team_id,
      guesserPlayerId: value.guesser_player_id,
      moutherPlayerId: value.mouther_player_id,
      words: value.words,
      prompt: value.prompt,
      guessedWordIndexes: value.guessed_word_indexes,
      durationMs: value.duration_ms
    },
    startedAt: Date.parse(value.started_at),
    status: value.status === "running" ? "running" : "completed",
    completedAt: value.completed_at ? Date.parse(value.completed_at) : null
  };
}

const STATUS_LABELS: Record<RoomPublicState["status"], string> = {
  lobby: "Lobby",
  in_progress: "W trakcie",
  paused: "Pauza",
  finished: "Zakończony"
};

export default function ControlRoomPage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;

  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [scores, setScores] = useState<TeamScore[]>([]);
  const [activeRun, setActiveRun] = useState<PersistedCompetitionRun | null>(null);
  const [activeMerlinTurn, setActiveMerlinTurn] = useState<PersistedMerlinTurn | null>(null);
  const [merlinTeamId, setMerlinTeamId] = useState("");
  const [merlinDescriberId, setMerlinDescriberId] = useState("");
  const [merlinGuesserId, setMerlinGuesserId] = useState("");
  const [merlinTimerDurationMs, setMerlinTimerDurationMs] = useState(60_000);
  const [merlinRecipientId, setMerlinRecipientId] = useState("");
  const [merlinGeneratedCount, setMerlinGeneratedCount] = useState(0);
  const [ustaTeamId, setUstaTeamId] = useState("");
  const [ustaGuesserId, setUstaGuesserId] = useState("");
  const [ustaMoutherId, setUstaMoutherId] = useState("");
  const [ustaPrompt, setUstaPrompt] = useState("");
  const [ustaTimedRound, setUstaTimedRound] = useState<UstaUstaLiveState | null>(null);
  const [ustaGuessInput, setUstaGuessInput] = useState("");
  const [revolverTeamOneId, setRevolverTeamOneId] = useState("");
  const [revolverTeamTwoId, setRevolverTeamTwoId] = useState("");
  const [revolverClueGiverOneId, setRevolverClueGiverOneId] = useState("");
  const [revolverClueGiverTwoId, setRevolverClueGiverTwoId] = useState("");
  const [revolverSecretWord, setRevolverSecretWord] = useState("");
  const [revolverGuessInput, setRevolverGuessInput] = useState("");
  const [revolverRound, setRevolverRound] = useState<RevolverLiveState | null>(null);
  const [nerdTeamOneId, setNerdTeamOneId] = useState("");
  const [nerdTeamTwoId, setNerdTeamTwoId] = useState("");
  const [nerdQuestion, setNerdQuestion] = useState("");
  const [nerdAnswerInput, setNerdAnswerInput] = useState("");
  const [nerdRound, setNerdRound] = useState<NerdLiveState | null>(null);
  const [bombaTeamOneId, setBombaTeamOneId] = useState("");
  const [bombaTeamTwoId, setBombaTeamTwoId] = useState("");
  const [bombaStartingTeamIndex, setBombaStartingTeamIndex] = useState<0 | 1>(0);
  const [bombaDescriberOneId, setBombaDescriberOneId] = useState("");
  const [bombaGuesserOneId, setBombaGuesserOneId] = useState("");
  const [bombaDescriberTwoId, setBombaDescriberTwoId] = useState("");
  const [bombaGuesserTwoId, setBombaGuesserTwoId] = useState("");
  const [bombaFirstPrompt, setBombaFirstPrompt] = useState("");
  const [bombaNextPrompt, setBombaNextPrompt] = useState("");
  const [bombaRound, setBombaRound] = useState<BombaLiveState | null>(null);
  const [graNaPTeamId, setGraNaPTeamId] = useState("");
  const [graNaPClueGiverId, setGraNaPClueGiverId] = useState("");
  const [graNaPFirstTarget, setGraNaPFirstTarget] = useState("");
  const [graNaPNextTarget, setGraNaPNextTarget] = useState("");
  const [graNaPClueText, setGraNaPClueText] = useState("");
  const [graNaPClueValid, setGraNaPClueValid] = useState<boolean | null>(null);
  const [graNaPRound, setGraNaPRound] = useState<GraNaPLiveState | null>(null);
  const [cichoTamTeamId, setCichoTamTeamId] = useState("");
  const [cichoTamActorId, setCichoTamActorId] = useState("");
  const [cichoTamFirstTarget, setCichoTamFirstTarget] = useState("");
  const [cichoTamNextTarget, setCichoTamNextTarget] = useState("");
  const [cichoTamRound, setCichoTamRound] = useState<CichoTamLiveState | null>(null);
  const [szpiegLocation, setSzpiegLocation] = useState("");
  const [szpiegIdentificationMinQuestions, setSzpiegIdentificationMinQuestions] = useState(4);
  const [szpiegActionType, setSzpiegActionType] = useState<"question" | "answer" | "spy_guess" | "spy_identification">("question");
  const [szpiegActorId, setSzpiegActorId] = useState("");
  const [szpiegTargetPlayerId, setSzpiegTargetPlayerId] = useState("");
  const [szpiegActionContent, setSzpiegActionContent] = useState("");
  const [szpiegRound, setSzpiegRound] = useState<PersistedSzpiegRound | null>(null);
  const [launchableCompetitions, setLaunchableCompetitions] = useState<LaunchableCompetitionDefinition[]>([]);
  const [selectedCompetitionKeys, setSelectedCompetitionKeys] = useState<string[]>([]);
  const [runReason, setRunReason] = useState("Przerwano na prośbę prowadzącego");
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [roomEvents, setRoomEvents] = useState<RoomEvent[]>([]);
  const [scoreEvents, setScoreEvents] = useState<ScoreEvent[]>([]);
  const [scoreReason, setScoreReason] = useState("Korekta prowadzącego");
  const [pin, setPin] = useState<string | null>(null);
  const [studioKey, setStudioKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("Łączenie z pokojem...");
  const expiringMerlinTurnId = useRef<string | null>(null);
  const expiringUstaRoundAt = useRef<string | null>(null);
  const expiringNerdRoundId = useRef<string | null>(null);
  const expiringBombaRoundId = useRef<string | null>(null);
  const expiringGraNaPRoundId = useRef<string | null>(null);
  const expiringCichoTamRoundId = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const [nextRoom, roster, nextScores, nextScoreEvents, nextRoomEvents, nextRun, nextMerlinTurn, nextUstaRound, nextRevolverRound, nextNerdRound, nextBombaRound, nextGraNaPRound, nextCichoTamRound, nextSzpiegRound, nextLaunchableCompetitions, serverClockOffset] = await Promise.all([
      getRoomPublicState(roomId),
      getRoomRoster(roomId),
      getRoomScores(roomId),
      getRecentScoreEvents(roomId),
      getRecentRoomEvents(roomId, 50),
      getActiveCompetitionRun(roomId),
      getActiveMerlinTurn(roomId),
      getActiveUstaUstaRound(roomId),
      getActiveRevolverRound(roomId),
      getActiveNerdRound(roomId),
      getActiveBombaRound(roomId),
      getActiveGraNaPRound(roomId),
      getActiveCichoTamRound(roomId),
      getActiveSzpiegRound(roomId),
      getLaunchableCompetitions(roomId),
      getServerClockOffsetMs().catch(() => 0)
    ]);
    setRoom(nextRoom);
    setSelectedCompetitionKeys((current) => current.length ? current : nextRoom.enabled_competitions);
    setPlayers(roster.players);
    setMerlinRecipientId((current) => roster.players.some((player) => player.id === current)
      ? current
      : roster.players.find((player) => player.team_id)?.id ?? roster.players[0]?.id ?? "");
    setMerlinTeamId((current) => {
      const currentTeamHasPair = roster.players.filter((player) => player.team_id === current).length >= 2;
      if (currentTeamHasPair) return current;
      return roster.teams.find((team) => roster.players.filter((player) => player.team_id === team.id).length >= 2)?.id ?? "";
    });
    setMerlinDescriberId((current) => roster.players.some((player) => player.id === current) ? current : "");
    setMerlinGuesserId((current) => roster.players.some((player) => player.id === current) ? current : "");
    setTeams(roster.teams);
    setScores(nextScores);
    setScoreEvents(nextScoreEvents);
    setRoomEvents(nextRoomEvents);
    setActiveRun(nextRun);
    setActiveMerlinTurn(nextMerlinTurn);
    setUstaTimedRound(nextUstaRound ? mapPersistedUstaUstaRound(nextUstaRound) : null);
    setRevolverRound(nextRevolverRound ? mapPersistedRevolverRound(nextRevolverRound) : null);
    setNerdRound(nextNerdRound ? mapPersistedNerdRound(nextNerdRound) : null);
    setBombaRound(nextBombaRound);
    setGraNaPRound(nextGraNaPRound);
    setCichoTamRound(nextCichoTamRound);
    setSzpiegRound(nextSzpiegRound);
    setNerdTeamOneId((current) => roster.teams.some((team) => team.id === current) ? current : roster.teams[0]?.id ?? "");
    setNerdTeamTwoId((current) => roster.teams.some((team) => team.id === current) ? current : roster.teams[1]?.id ?? "");
    const bombaTeamOne = roster.teams.some((team) => team.id === bombaTeamOneId)
      ? bombaTeamOneId : roster.teams[0]?.id ?? "";
    const bombaTeamTwo = roster.teams.some((team) => team.id === bombaTeamTwoId && team.id !== bombaTeamOne)
      ? bombaTeamTwoId : roster.teams.find((team) => team.id !== bombaTeamOne)?.id ?? "";
    setBombaTeamOneId(bombaTeamOne);
    setBombaTeamTwoId(bombaTeamTwo);
    const bombaMembersOne = roster.players.filter((player) => player.team_id === bombaTeamOne);
    const bombaMembersTwo = roster.players.filter((player) => player.team_id === bombaTeamTwo);
    const bombaDescriberOne = bombaMembersOne.some((player) => player.id === bombaDescriberOneId)
      ? bombaDescriberOneId : bombaMembersOne[0]?.id ?? "";
    const bombaGuesserOne = bombaMembersOne.some((player) => player.id === bombaGuesserOneId && player.id !== bombaDescriberOne)
      ? bombaGuesserOneId : bombaMembersOne.find((player) => player.id !== bombaDescriberOne)?.id ?? "";
    const bombaDescriberTwo = bombaMembersTwo.some((player) => player.id === bombaDescriberTwoId)
      ? bombaDescriberTwoId : bombaMembersTwo[0]?.id ?? "";
    const bombaGuesserTwo = bombaMembersTwo.some((player) => player.id === bombaGuesserTwoId && player.id !== bombaDescriberTwo)
      ? bombaGuesserTwoId : bombaMembersTwo.find((player) => player.id !== bombaDescriberTwo)?.id ?? "";
    setBombaDescriberOneId(bombaDescriberOne);
    setBombaGuesserOneId(bombaGuesserOne);
    setBombaDescriberTwoId(bombaDescriberTwo);
    setBombaGuesserTwoId(bombaGuesserTwo);
    const graNaPTeam = nextGraNaPRound?.status === "running"
      ? nextGraNaPRound.team_id
      : roster.teams.some((team) => team.id === graNaPTeamId) ? graNaPTeamId : roster.teams[0]?.id ?? "";
    setGraNaPTeamId(graNaPTeam);
    const graNaPMembers = roster.players.filter((player) => player.team_id === graNaPTeam);
    const usedGraNaPClueGivers = new Set(nextRoomEvents
      .filter((event) => event.event_type === "gra_na_p_round_prepared")
      .map((event) => event.public_payload.clue_giver_id)
      .filter((id): id is string => typeof id === "string"));
    setGraNaPClueGiverId(nextGraNaPRound?.status === "running"
      ? nextGraNaPRound.clue_giver_id
      : graNaPMembers.find((player) => !usedGraNaPClueGivers.has(player.id))?.id ?? "");
    const cichoTeam = nextCichoTamRound?.status === "running" ? nextCichoTamRound.team_id
      : roster.teams.some((team) => team.id === cichoTamTeamId) ? cichoTamTeamId : roster.teams[0]?.id ?? "";
    setCichoTamTeamId(cichoTeam);
    const cichoMembers = roster.players.filter((player) => player.team_id === cichoTeam);
    const usedCichoActors = new Set(nextRoomEvents.filter((event) => event.event_type === "cicho_tam_round_prepared")
      .map((event) => event.public_payload.actor_player_id).filter((id): id is string => typeof id === "string"));
    setCichoTamActorId(nextCichoTamRound?.status === "running" ? nextCichoTamRound.actor_player_id
      : cichoMembers.find((player) => !usedCichoActors.has(player.id))?.id ?? cichoMembers[0]?.id ?? "");
    setRevolverTeamOneId((current) => roster.teams.some((team) => team.id === current) ? current : roster.teams[0]?.id ?? "");
    setRevolverTeamTwoId((current) => roster.teams.some((team) => team.id === current) ? current : roster.teams[1]?.id ?? "");
    setRevolverClueGiverOneId((current) => roster.players.some((player) => player.id === current)
      ? current : roster.players.find((player) => player.team_id === (roster.teams[0]?.id ?? ""))?.id ?? "");
    setRevolverClueGiverTwoId((current) => roster.players.some((player) => player.id === current)
      ? current : roster.players.find((player) => player.team_id === (roster.teams[1]?.id ?? ""))?.id ?? "");
    setLaunchableCompetitions(nextLaunchableCompetitions);
    setClockOffsetMs(serverClockOffset);
  }, [roomId]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setClockNow(Date.now()), 250);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!activeMerlinTurn || activeMerlinTurn.status !== "running") {
      expiringMerlinTurnId.current = null;
      return;
    }

    const remainingMs = getPersistedRemainingMs(activeMerlinTurn, clockNow + clockOffsetMs);
    if (remainingMs === null || remainingMs > 0 || expiringMerlinTurnId.current === activeMerlinTurn.id) return;

    expiringMerlinTurnId.current = activeMerlinTurn.id;
    void transitionMerlinTurn(activeMerlinTurn.id, "complete", activeMerlinTurn.revision)
      .then(async () => {
        await refresh();
        setNotice("Czas minął. Tura Merlin, Monro została automatycznie zakończona.");
      })
      .catch(async (error: unknown) => {
        expiringMerlinTurnId.current = null;
        await refresh().catch(() => undefined);
        const message = error instanceof Error ? error.message : "Nie udało się automatycznie zakończyć tury.";
        if (!message.includes("REVISION_CONFLICT")) setNotice(message);
      });
  }, [activeMerlinTurn, clockNow, clockOffsetMs, refresh]);

  useEffect(() => {
    if (!ustaTimedRound || ustaTimedRound.status !== "running") {
      expiringUstaRoundAt.current = null;
      return;
    }
    const remaining = getUstaUstaRemainingMs(ustaTimedRound, clockNow + clockOffsetMs);
    if (remaining > 0 || expiringUstaRoundAt.current === ustaTimedRound.id) return;
    expiringUstaRoundAt.current = ustaTimedRound.id;
    void completePersistedUstaUstaRound(ustaTimedRound.id, ustaTimedRound.revision)
      .then(async (result) => {
        await refresh();
        setNotice(`Czas minął. Usta Usta: ${result.score}/${result.total_words} pkt.`);
      })
      .catch(async (error: unknown) => {
        await refresh().catch(() => undefined);
        const message = error instanceof Error ? error.message : "Nie udało się zakończyć rundy Usta Usta.";
        if (!message.includes("REVISION_CONFLICT")) setNotice(message);
      });
  }, [ustaTimedRound, clockNow, clockOffsetMs, refresh]);

  useEffect(() => {
    if (!graNaPRound || graNaPRound.status !== "running") {
      expiringGraNaPRoundId.current = null;
      return;
    }
    const timedRound: GraNaPTimedRound = {
      teamId: graNaPRound.team_id,
      clueGiverId: graNaPRound.clue_giver_id,
      targetWord: graNaPRound.target_word,
      startedAt: Date.parse(graNaPRound.started_at),
      durationMs: graNaPRound.duration_ms,
      correctCount: graNaPRound.correct_count,
      forfeitedCount: graNaPRound.forfeited_count,
      attemptCount: graNaPRound.attempt_count,
      status: "running",
      completedAt: null
    };
    const remaining = getGraNaPRemainingMs(timedRound, clockNow + clockOffsetMs);
    if (remaining > 0 || expiringGraNaPRoundId.current === graNaPRound.id) return;
    expiringGraNaPRoundId.current = graNaPRound.id;
    void expireGraNaPRound(graNaPRound.id, graNaPRound.revision)
      .then(async (result) => {
        await setPlayerPrivateState(roomId, graNaPRound.clue_giver_id, "none", {});
        await refresh();
        setNotice(`Koniec minuty Gra na P. Zaliczone hasła: ${result.correct_count}.`);
      })
      .catch(async (error: unknown) => {
        expiringGraNaPRoundId.current = null;
        await refresh().catch(() => undefined);
        const message = error instanceof Error ? error.message : "Nie udało się zakończyć tury Gra na P.";
        if (!message.includes("REVISION_CONFLICT") && !message.includes("GRA_NA_P_CLOCK_NOT_EXPIRED")) setNotice(message);
      });
  }, [graNaPRound, clockNow, clockOffsetMs, refresh, roomId]);

  useEffect(() => {
    if (!cichoTamRound || cichoTamRound.status !== "running") { expiringCichoTamRoundId.current = null; return; }
    const remaining = Math.max(0, cichoTamRound.duration_ms - Math.max(0, clockNow + clockOffsetMs - Date.parse(cichoTamRound.started_at)));
    if (remaining > 0 || expiringCichoTamRoundId.current === cichoTamRound.id) return;
    expiringCichoTamRoundId.current = cichoTamRound.id;
    void expireCichoTamRound(cichoTamRound.id, cichoTamRound.revision)
      .then(async (result) => { await setPlayerPrivateState(roomId, cichoTamRound.actor_player_id, "none", {}); await refresh(); setNotice(`Koniec minuty Cicho tam. Odgadnięte hasła: ${result.correct_count}.`); })
      .catch(async (error: unknown) => { expiringCichoTamRoundId.current = null; await refresh().catch(() => undefined); const message = error instanceof Error ? error.message : "Nie udało się zakończyć Cicho tam."; if (!message.includes("REVISION_CONFLICT") && !message.includes("CICHO_TAM_CLOCK_NOT_EXPIRED")) setNotice(message); });
  }, [cichoTamRound, clockNow, clockOffsetMs, refresh, roomId]);

  useEffect(() => {
    if (!bombaRound || bombaRound.status !== "running") {
      expiringBombaRoundId.current = null;
      return;
    }
    const startedAt = Date.parse(bombaRound.started_at);
    const remaining = getBombaRemainingMs({
      teamIds: [bombaRound.team_one_id, bombaRound.team_two_id],
      scoreAtStart: [bombaRound.score_one_at_start, bombaRound.score_two_at_start],
      durationMs: bombaRound.duration_ms,
      startedAt,
      activeTeamIndex: bombaRound.active_team_index,
      currentPrompt: bombaRound.current_prompt,
      promptsUsed: bombaRound.prompts_used,
      status: bombaRound.status,
      winnerTeamId: bombaRound.winner_team_id,
      completedAt: bombaRound.completed_at ? Date.parse(bombaRound.completed_at) : null
    }, clockNow + clockOffsetMs);
    if (remaining > 0 || expiringBombaRoundId.current === bombaRound.id) return;
    expiringBombaRoundId.current = bombaRound.id;
    void expireBombaRound(bombaRound.id, bombaRound.revision)
      .then(async (result) => {
        await clearBombaPrivateRoles(bombaRound);
        await refresh();
        setNotice(`Bomba wybuchła! Wygrywa ${teams.find((team) => team.id === result.winner_team_id)?.name ?? "druga drużyna"}.`);
      })
      .catch(async (error: unknown) => {
        expiringBombaRoundId.current = null;
        await refresh().catch(() => undefined);
        const message = error instanceof Error ? error.message : "Nie udało się zakończyć finału Bomba.";
        if (!message.includes("REVISION_CONFLICT") && !message.includes("BOMBA_CLOCK_NOT_EXPIRED")) setNotice(message);
      });
  }, [bombaRound, clockNow, clockOffsetMs, refresh, teams]);

  useEffect(() => {
    if (!nerdRound || nerdRound.status !== "running") {
      expiringNerdRoundId.current = null;
      return;
    }
    const remaining = getNerdClockRemainingMs(nerdRound.clock, clockNow + clockOffsetMs);
    if (remaining > 0 || expiringNerdRoundId.current === nerdRound.id) return;
    expiringNerdRoundId.current = nerdRound.id;
    void expirePersistedNerdRound(nerdRound.id, nerdRound.revision)
      .then(async (result) => {
        await refresh();
        setNotice(`Gra Nerda: czas minął. Wygrywa ${teams.find((team) => team.id === result.winner_team_id)?.name ?? "druga drużyna"}.`);
      })
      .catch(async (error: unknown) => {
        expiringNerdRoundId.current = null;
        await refresh().catch(() => undefined);
        const message = error instanceof Error ? error.message : "Nie udało się zakończyć zegara Gra Nerda.";
        if (!message.includes("REVISION_CONFLICT") && !message.includes("NERD_CLOCK_NOT_EXPIRED")) setNotice(message);
      });
  }, [nerdRound, clockNow, clockOffsetMs, refresh, teams]);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    setPin(sessionStorage.getItem(`zp-host-pin:${roomId}`));
    setStudioKey(sessionStorage.getItem(`zp-studio-key:${roomId}`));

    async function connect() {
      try {
        await ensureAnonymousSession();
        if (!active) return;

        await refresh();
        if (!active) return;

        setNotice("Pokój działa. Zmiany uczestników pojawią się automatycznie.");
        setLoading(false);
        unsubscribe = subscribeToRoom(roomId, () => {
          void refresh().catch((error: unknown) => {
            if (active) {
              setNotice(error instanceof Error ? error.message : "Nie udało się odświeżyć lobby.");
            }
          });
        });
      } catch (error) {
        if (active) {
          setNotice(error instanceof Error ? error.message : "Nie udało się połączyć z pokojem.");
          setLoading(false);
        }
      }
    }

    void connect();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [roomId, refresh]);

  async function changeTeam(playerId: string, teamId: string) {
    setPending(true);
    try {
      await assignPlayerTeam(roomId, playerId, teamId || null);
      await refresh();
      setNotice("Przydział drużyny zapisany.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zmienić drużyny.");
    } finally {
      setPending(false);
    }
  }

  async function removePlayer(player: RoomPlayer) {
    const confirmed = window.confirm(
      `Usunąć gracza „${player.nickname}” z tego pokoju?`
    );
    if (!confirmed) return;

    setPending(true);
    try {
      await removeRoomPlayer(roomId, player.id, "Usunięty przez prowadzącego");
      await refresh();
      setNotice(`${player.nickname} został usunięty z pokoju.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się usunąć gracza.");
    } finally {
      setPending(false);
    }
  }

  async function randomizeTeams() {
    setPending(true);
    try {
      await autoAssignRoomPlayers(roomId);
      await refresh();
      setNotice("Drużyny rozlosowane. Skład jest możliwie równy.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się rozlosować drużyn.");
    } finally {
      setPending(false);
    }
  }

  async function changeConfiguration(
    patch: Partial<{
      maxPlayers: number;
      teamCount: number;
      hostMode: HostMode;
      hostPersona: HostPersona;
    }>
  ) {
    if (!room) return;

    const configuration = {
      maxPlayers: patch.maxPlayers ?? room.max_players,
      teamCount: patch.teamCount ?? room.team_count,
      hostMode: patch.hostMode ?? room.host_mode,
      hostPersona: patch.hostPersona ?? room.host_persona
    };

    setPending(true);
    try {
      await updateRoomConfiguration(roomId, configuration);
      await refresh();
      setNotice(
        patch.teamCount !== undefined && patch.teamCount !== room.team_count
          ? "Zmieniono liczbę drużyn. Przypisz lub rozlosuj graczy ponownie."
          : "Ustawienia wieczoru zapisane."
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zapisać ustawień.");
    } finally {
      setPending(false);
    }
  }

  async function performRunAction(action: CompetitionRunAction) {
    if (!activeRun) return;

    if (action === "complete" && !window.confirm("Zakończyć tę konkurencję?")) return;
    if (action === "abort" && !window.confirm("Przerwać konkurencję? To zakończy jej przebieg.")) return;

    setPending(true);
    try {
      await transitionPersistedCompetitionRun(
        activeRun.id,
        action,
        activeRun.revision,
        action === "abort" ? runReason : undefined
      );
      await refresh();
      setNotice(
        action === "advance_turn"
          ? "Przekazano kolej następnemu uczestnikowi."
          : action === "start"
            ? "Konkurencja rozpoczęta."
            : action === "pause"
              ? "Konkurencja wstrzymana."
              : action === "resume"
                ? "Konkurencja wznowiona."
                : action === "complete"
                  ? "Konkurencja zakończona."
                  : "Konkurencja przerwana."
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się zmienić stanu konkurencji.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Stan zmienił się na innym ekranie. Pobrano najnowszą wersję; spróbuj ponownie.");
      } else {
        setNotice(message);
      }
    } finally {
      setPending(false);
    }
  }


  async function prepareSzpiegRound() {
    if (!szpiegLocation.trim() || players.filter((player) => player.team_id).length < 2) {
      setNotice("Wpisz lokalizację i przypisz co najmniej dwóch graczy do drużyn.");
      return;
    }
    if (!Number.isInteger(szpiegIdentificationMinQuestions) || szpiegIdentificationMinQuestions < 4 || szpiegIdentificationMinQuestions > 30) {
      setNotice("Próg wskazania szpiega musi wynosić od 4 do 30 pytań.");
      return;
    }
    setPending(true);
    try {
      await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
      const created = await createPersistedSzpiegRound(roomId, szpiegLocation.trim(), szpiegIdentificationMinQuestions);
      const roster = players.filter((player) => created.player_ids.includes(player.id));
      const spyIndex = roster.findIndex((player) => player.id === created.spy_player_id);
      if (roster.length !== created.player_ids.length || spyIndex < 0) {
        throw new Error("SZPIEG_ROSTER_CHANGED_DURING_DEAL");
      }
      const draft: SzpiegRound = {
        players: roster.map((player) => ({ playerId: player.id, nickname: player.nickname })),
        spyPlayerId: created.spy_player_id,
        location: created.location,
        roundNumber: created.round_number,
        status: "dealt"
      };
      // The persisted server-side random draw is authoritative. Inject a value
      // that reproduces that exact index so the shared engine builds safe payloads.
      const assignments = createSzpiegPrivateAssignments(draft);
      await Promise.all(assignments.map((assignment) =>
        setPlayerPrivateState(roomId, assignment.playerId, assignment.privateKind, assignment.payload)
      ));
      setSzpiegRound(created);
      setSzpiegLocation("");
      await refresh();
      setNotice("Szpieg: karty rozdane prywatnie. Każdy gracz sprawdza swój telefon; lokalizacji nie ma na Studio TV.");
    } catch (error) {
      await refresh().catch(() => undefined);
      setNotice(error instanceof Error ? error.message : "Nie udało się rozdać kart Szpieg.");
    } finally {
      setPending(false);
    }
  }


  async function submitSzpiegActivity() {
    if (!szpiegRound || szpiegRound.status !== "running") return;
    const isAttempt = szpiegActionType === "spy_guess" || szpiegActionType === "spy_identification";
    if (!szpiegActionContent.trim() && szpiegActionType !== "spy_identification") return;
    if (isAttempt && !szpiegActorId) {
      setNotice("Wskaż osobę zgłaszającą próbę.");
      return;
    }
    if (szpiegActionType === "spy_identification" && !szpiegTargetPlayerId) {
      setNotice("Wybierz osobę wskazywaną jako szpieg.");
      return;
    }
    setPending(true);
    try {
      if (szpiegActionType === "spy_guess" || szpiegActionType === "spy_identification") {
        const result = await resolveSzpiegAttempt({
          roundId: szpiegRound.id,
          attemptType: szpiegActionType,
          actorPlayerId: szpiegActorId,
          ...(szpiegActionType === "spy_guess"
            ? { guess: szpiegActionContent.trim() }
            : { targetPlayerId: szpiegTargetPlayerId })
        });
        await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
        const winnerName = teams.find((team) => team.id === result.winner_team_id)?.name ?? "Zwycięska drużyna";
        setSzpiegActionContent("");
        setSzpiegTargetPlayerId("");
        await refresh();
        setNotice(`${result.correct ? "Prawidłowa próba!" : "Nieudana próba."} ${winnerName} wygrywa rozdanie i otrzymuje 5 punktów.`);
      } else {
        await recordSzpiegActivity({ roundId: szpiegRound.id, actionType: szpiegActionType,
          actorPlayerId: szpiegActorId || null, content: szpiegActionContent.trim() });
        setSzpiegActionContent("");
        await refresh();
        setNotice("Zapisano przebieg Szpiega. Wydarzenie jest widoczne na Studio.");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zapisać akcji Szpiega.");
    } finally { setPending(false); }
  }

  async function finishSzpiegRound() {
    if (!szpiegRound || szpiegRound.status !== "running") return;
    setPending(true);
    try {
      await completeSzpiegRound(szpiegRound.id);
      await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
      await refresh();
      setNotice("Rozdanie Szpieg zakończone. Przygotuj nowe hasło do kolejnego rozdania.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zakończyć rozdania Szpieg.");
    } finally {
      setPending(false);
    }
  }

  async function prepareUstaUstaRound() {
    if (!ustaTeamId || !ustaGuesserId || !ustaMoutherId || ustaGuesserId === ustaMoutherId) {
      setNotice("Wybierz dwie różne osoby z tej samej drużyny.");
      return;
    }
    if (!ustaPrompt.trim()) {
      setNotice("Wpisz zdanie lub hasło do odczytania z ruchu ust.");
      return;
    }

    setPending(true);
    try {
      const draft = createUstaUstaRound({
        teamId: ustaTeamId,
        guesserPlayerId: ustaGuesserId,
        moutherPlayerId: ustaMoutherId,
        prompt: ustaPrompt,
        durationMs: 60_000
      });
      const assignments = createUstaUstaPrivateAssignments(draft);
      await Promise.all(players.map((player) =>
        setPlayerPrivateState(roomId, player.id, "none", {})
      ));
      await Promise.all(assignments.map((assignment) =>
        setPlayerPrivateState(roomId, assignment.playerId, assignment.privateKind, assignment.payload)
      ));

      // The server starts the authoritative 60-second clock only after private
      // role delivery succeeds. Prompt and word list never enter public events.
      const persisted = await createPersistedUstaUstaRound(roomId, {
        teamId: draft.teamId,
        guesserPlayerId: draft.guesserPlayerId,
        moutherPlayerId: draft.moutherPlayerId,
        prompt: draft.prompt,
        words: draft.words
      });
      setUstaTimedRound(mapPersistedUstaUstaRound(persisted));
      expiringUstaRoundAt.current = null;
      setUstaGuessInput("");
      setUstaPrompt("");
      await refresh();
      setNotice("Usta Usta przygotowane. Runda i minutnik są zapisane na serwerze; hasło widzi wyłącznie osoba pokazująca.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się przygotować rundy Usta Usta.");
    } finally {
      setPending(false);
    }
  }

  function randomizeUstaPair(teamId: string) {
    const members = players.filter((player) => player.team_id === teamId);
    if (members.length < 2) {
      setUstaGuesserId("");
      setUstaMoutherId("");
      return;
    }
    // Fisher–Yates gives every player pair an unbiased random ordering.
    const shuffled = [...members];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    setUstaGuesserId(shuffled[0].id);
    setUstaMoutherId(shuffled[1].id);
  }

  async function submitUstaUstaGuess() {
    if (!ustaTimedRound || ustaTimedRound.status !== "running" || !ustaGuessInput.trim()) return;
    setPending(true);
    try {
      const result = await submitPersistedUstaUstaGuess(
        ustaTimedRound.id, ustaTimedRound.revision, ustaGuessInput
      );
      setUstaGuessInput("");
      await refresh();
      if (result.expired) {
        setNotice("Czas minął. Runda Usta Usta została zakończona.");
      } else if (result.accepted) {
        setNotice("Słowo zaliczone: +1 punkt.");
      } else {
        setNotice("Nie zaliczono słowa. Spróbuj ponownie.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć słowa.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Runda zmieniła się na innym ekranie. Pobrano najnowszy stan; punkt nie został naliczony drugi raz.");
      } else {
        setNotice(message);
      }
    } finally {
      setPending(false);
    }
  }

  async function finishUstaUstaRound() {
    if (!ustaTimedRound || ustaTimedRound.status !== "running") return;
    setPending(true);
    try {
      const result = await completePersistedUstaUstaRound(ustaTimedRound.id, ustaTimedRound.revision);
      await refresh();
      setNotice(`Usta Usta zakończone. Drużyna zdobyła ${result.score}/${result.total_words} pkt.`);
    } catch (error) {
      await refresh().catch(() => undefined);
      setNotice(error instanceof Error ? error.message : "Nie udało się zakończyć rundy.");
    } finally {
      setPending(false);
    }
  }

  async function prepareNerdRound() {
    if (!nerdTeamOneId || !nerdTeamTwoId || nerdTeamOneId === nerdTeamTwoId || !nerdQuestion.trim()) {
      setNotice("Wybierz dwie różne drużyny i wpisz pytanie otwarte.");
      return;
    }
    setPending(true);
    try {
      const created = await createNerdRound(roomId, nerdTeamOneId, nerdTeamTwoId, nerdQuestion.trim());
      setNerdRound(mapPersistedNerdRound(created));
      expiringNerdRoundId.current = null;
      setNerdAnswerInput("");
      setNerdQuestion("");
      await refresh();
      setNotice("Gra Nerda wystartowała. Obie drużyny mają po 20 sekund; po poprawnej, nowej odpowiedzi ruch przechodzi na przeciwników.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się uruchomić Gra Nerda.");
    } finally {
      setPending(false);
    }
  }

  async function resolveNerdAnswer(isCorrect: boolean) {
    if (!nerdRound || nerdRound.status !== "running" || !nerdAnswerInput.trim()) return;
    setPending(true);
    try {
      const result = await submitPersistedNerdAnswer(nerdRound.id, nerdRound.revision, nerdAnswerInput, isCorrect);
      setNerdAnswerInput("");
      await refresh();
      if (result.expired) {
        setNotice("Czas minął. Gra Nerda zakończona.");
      } else if (result.accepted) {
        setNotice("Odpowiedź zaliczona. Ruch przechodzi na drugą drużynę.");
      } else if (result.duplicate) {
        setNotice("Ta odpowiedź już padła. Zegar tej samej drużyny nadal biegnie.");
      } else {
        setNotice("Odpowiedź niezaliczona. Zegar tej samej drużyny nadal biegnie.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć odpowiedzi Gra Nerda.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Zegar zmienił się na innym ekranie. Pobrano najnowszy stan.");
      } else setNotice(message);
    } finally {
      setPending(false);
    }
  }

  async function prepareCichoTamRound() {
    if (!cichoTamTeamId || !cichoTamActorId || !cichoTamFirstTarget.trim()) {
      setNotice("Wybierz drużynę, osobę pokazującą i hasło."); return;
    }
    setPending(true);
    try {
      await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
      const created = await createCichoTamRound(roomId, cichoTamTeamId, cichoTamActorId, cichoTamFirstTarget.trim());
      await setPlayerPrivateState(roomId, created.actor_player_id, "cicho-tam", { role: "actor", target_text: created.target_text });
      setCichoTamRound(created); setCichoTamFirstTarget(""); setCichoTamNextTarget(""); expiringCichoTamRoundId.current = null;
      await refresh(); setNotice("Cicho tam wystartowało. Osoba pokazująca ma 60 sekund — bez mówienia i rysowania.");
    } catch (error) { await refresh().catch(() => undefined); setNotice(error instanceof Error ? error.message : "Nie udało się uruchomić Cicho tam."); }
    finally { setPending(false); }
  }

  async function submitCichoTamTarget() {
    if (!cichoTamRound || cichoTamRound.status !== "running" || !cichoTamNextTarget.trim()) return;
    setPending(true);
    try {
      const result = await submitCichoTamCorrect(cichoTamRound.id, cichoTamRound.revision, cichoTamNextTarget.trim());
      if (result.expired) {
        await setPlayerPrivateState(roomId, cichoTamRound.actor_player_id, "none", {});
        setNotice("Czas minął przed zatwierdzeniem hasła.");
      } else if (result.target_text) {
        await adjustTeamScore(roomId, cichoTamRound.team_id, 1, "Cicho tam — odgadnięte hasło");
        await setPlayerPrivateState(roomId, cichoTamRound.actor_player_id, "cicho-tam", { role: "actor", target_text: result.target_text });
        setNotice("Hasło zaliczone: +1 pkt. Kolejne hasło wysłane osobie pokazującej.");
      }
      setCichoTamNextTarget(""); await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć hasła Cicho tam.";
      if (message.includes("REVISION_CONFLICT")) { await refresh(); setNotice("Stan rundy zmienił się na innym ekranie. Pobrano najnowszy stan."); }
      else setNotice(message);
    } finally { setPending(false); }
  }

  async function prepareGraNaPRound() {
    if (!graNaPTeamId || !graNaPClueGiverId || graNaPUsedClueGiverIds.has(graNaPClueGiverId) || !graNaPFirstTarget.trim() ||
        graNaPFirstTarget.trim().split(/\s+/u).length !== 1) {
      setNotice("Wybierz drużynę, podpowiadającego i jednowyrazowe hasło.");
      return;
    }
    setPending(true);
    try {
      await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
      const created = await createGraNaPRound(roomId, graNaPTeamId, graNaPClueGiverId, graNaPFirstTarget.trim());
      await setPlayerPrivateState(roomId, created.clue_giver_id, "gra-na-p", {
        role: "clue-giver",
        target_word: created.target_word
      });
      setGraNaPRound(created);
      setGraNaPFirstTarget("");
      setGraNaPNextTarget("");
      setGraNaPClueText("");
      setGraNaPClueValid(null);
      expiringGraNaPRoundId.current = null;
      await refresh();
      setNotice("Gra na P wystartowała. Podpowiadający ma pełną minutę.");
    } catch (error) {
      await refresh().catch(() => undefined);
      setNotice(error instanceof Error ? error.message : "Nie udało się uruchomić Gra na P.");
    } finally {
      setPending(false);
    }
  }

  async function checkGraNaPClue() {
    if (!graNaPRound || graNaPRound.status !== "running") return;
    try {
      const result = resolveGraNaPClue(graNaPClueText);
      setGraNaPClueValid(result.valid);
      if (result.valid) {
        setNotice("Podpowiedź jest zgodna z zasadą P. Drużyna może dalej zgadywać.");
        return;
      }
      if (!graNaPNextTarget.trim() || graNaPNextTarget.trim().split(/\s+/u).length !== 1) {
        setNotice("Podpowiedź złamała zasadę P. Wpisz nowe jednowyrazowe hasło — obecne przepada bez kary punktowej.");
        return;
      }
      await submitGraNaPResult("forfeit");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się sprawdzić podpowiedzi.");
    }
  }

  async function submitGraNaPResult(eventType: "correct" | "forfeit") {
    if (!graNaPRound || graNaPRound.status !== "running") return;
    if (!graNaPNextTarget.trim() || graNaPNextTarget.trim().split(/\s+/u).length !== 1) {
      setNotice("Wpisz następne jednowyrazowe hasło.");
      return;
    }
    setPending(true);
    try {
      const result = await submitGraNaPEvent(
        graNaPRound.id, graNaPRound.revision, eventType, graNaPNextTarget.trim()
      );
      if (result.expired) {
        await setPlayerPrivateState(roomId, graNaPRound.clue_giver_id, "none", {});
        setNotice("Minuta skończyła się przed rozliczeniem hasła.");
      } else if (result.target_word) {
        await setPlayerPrivateState(roomId, graNaPRound.clue_giver_id, "gra-na-p", {
          role: "clue-giver",
          target_word: result.target_word
        });
        setNotice(eventType === "correct"
          ? "Hasło zaliczone. Nowe hasło wysłane do podpowiadającego."
          : "Hasło przepada bez kary. Nowe hasło wysłane do podpowiadającego.");
      }
      setGraNaPNextTarget("");
      setGraNaPClueText("");
      setGraNaPClueValid(null);
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć hasła Gra na P.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Stan tury zmienił się na innym ekranie. Pobrano najnowszy stan.");
      } else setNotice(message);
    } finally {
      setPending(false);
    }
  }

  async function syncBombaPrivateRoles(
    round: PersistedBombaRound,
    activeTeamIndex: 0 | 1,
    prompt: string
  ) {
    const assignments = createBombaPrivateAssignments({
      describerOneId: round.describer_one_id,
      guesserOneId: round.guesser_one_id,
      describerTwoId: round.describer_two_id,
      guesserTwoId: round.guesser_two_id,
      activeTeamIndex,
      prompt
    });
    await Promise.all(assignments.map((assignment) =>
      setPlayerPrivateState(roomId, assignment.playerId, assignment.privateKind, assignment.payload)
    ));
  }

  async function clearBombaPrivateRoles(round: PersistedBombaRound) {
    await Promise.all([
      round.describer_one_id, round.guesser_one_id,
      round.describer_two_id, round.guesser_two_id
    ].map((playerId) => setPlayerPrivateState(roomId, playerId, "none", {})));
  }

  async function prepareBombaRound() {
    if (!bombaTeamOneId || !bombaTeamTwoId || bombaTeamOneId === bombaTeamTwoId ||
        !bombaDescriberOneId || !bombaGuesserOneId || !bombaDescriberTwoId || !bombaGuesserTwoId ||
        bombaDescriberOneId === bombaGuesserOneId || bombaDescriberTwoId === bombaGuesserTwoId ||
        !bombaFirstPrompt.trim() || bombaFirstPrompt.trim().split(/\s+/u).length !== 2) {
      setNotice("Wybierz dwie drużyny, po parze opisujący/zgadujący i wpisz dwuwyrazowe hasło.");
      return;
    }
    setPending(true);
    try {
      const created = await createBombaRound(
        roomId, bombaTeamOneId, bombaTeamTwoId, bombaStartingTeamIndex,
        bombaDescriberOneId, bombaGuesserOneId, bombaDescriberTwoId, bombaGuesserTwoId,
        bombaFirstPrompt.trim()
      );
      await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
      await syncBombaPrivateRoles(created, created.active_team_index, created.current_prompt);
      setBombaRound(created);
      setBombaFirstPrompt("");
      setBombaNextPrompt("");
      expiringBombaRoundId.current = null;
      await refresh();
      setNotice(`Bomba wystartowała. Czas: ${Math.ceil(created.duration_ms / 1000)} s. Zegar nie resetuje się przy przekazaniu.`);
    } catch (error) {
      await refresh().catch(() => undefined);
      setNotice(error instanceof Error ? error.message : "Nie udało się uruchomić finału Bomba.");
    } finally {
      setPending(false);
    }
  }

  async function resolveBombaAnswer(isCorrect: boolean) {
    if (!bombaRound || bombaRound.status !== "running") return;
    if (isCorrect && !bombaNextPrompt.trim()) {
      setNotice("Po poprawnej odpowiedzi wpisz kolejne hasło — nie można pasować.");
      return;
    }
    setPending(true);
    try {
      const result = await submitBombaAnswer(
        bombaRound.id, bombaRound.revision, isCorrect, isCorrect ? bombaNextPrompt.trim() : undefined
      );
      setBombaNextPrompt("");
      if (result.expired) {
        await clearBombaPrivateRoles(bombaRound);
      } else if (result.accepted && result.active_team_index !== undefined && result.current_prompt) {
        await syncBombaPrivateRoles(bombaRound, result.active_team_index, result.current_prompt);
      }
      await refresh();
      if (result.expired) {
        setNotice("Bomba wybuchła przed rozliczeniem odpowiedzi.");
      } else if (result.accepted) {
        setNotice("Hasło odgadnięte. Bomba przekazana drugiej drużynie, nowy podpowiadający otrzymał hasło.");
      } else {
        setNotice("Odpowiedź niezaliczona. Bomba zostaje u tej samej drużyny.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć odpowiedzi Bomba.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Stan finału zmienił się na innym ekranie. Pobrano najnowszy stan.");
      } else setNotice(message);
    } finally {
      setPending(false);
    }
  }

  function pickRevolverClueGiver(teamId: string, avoidPlayerId?: string | null): string {
    const members = players.filter((player) => player.team_id === teamId);
    const alternatives = avoidPlayerId ? members.filter((player) => player.id !== avoidPlayerId) : members;
    const pool = alternatives.length ? alternatives : members;
    return pool[Math.floor(Math.random() * pool.length)]?.id ?? "";
  }

  async function prepareRevolverRound() {
    if (!revolverTeamOneId || !revolverTeamTwoId || revolverTeamOneId === revolverTeamTwoId ||
        !revolverClueGiverOneId || !revolverClueGiverTwoId ||
        revolverClueGiverOneId === revolverClueGiverTwoId || !revolverSecretWord.trim()) {
      setNotice("Wybierz dwie drużyny, po jednym podpowiadającym z każdej i jedno hasło.");
      return;
    }
    setPending(true);
    try {
      // If the same teams play another round, avoid repeating their previous clue-givers whenever possible.
      const clueGiverOneId = revolverRound?.status === "completed" &&
        revolverRound.team_one_id === revolverTeamOneId &&
        revolverRound.clue_giver_one_id === revolverClueGiverOneId
        ? pickRevolverClueGiver(revolverTeamOneId, revolverRound.clue_giver_one_id)
        : revolverClueGiverOneId;
      const clueGiverTwoId = revolverRound?.status === "completed" &&
        revolverRound.team_two_id === revolverTeamTwoId &&
        revolverRound.clue_giver_two_id === revolverClueGiverTwoId
        ? pickRevolverClueGiver(revolverTeamTwoId, revolverRound.clue_giver_two_id)
        : revolverClueGiverTwoId;
      setRevolverClueGiverOneId(clueGiverOneId);
      setRevolverClueGiverTwoId(clueGiverTwoId);
      // Reuse the pure rules validator before sending the round to PostgreSQL.
      const validatedRound = createRevolverRound({
        secretWord: revolverSecretWord,
        teamOneId: revolverTeamOneId,
        teamTwoId: revolverTeamTwoId,
        teamOneClueGiverId: clueGiverOneId,
        teamTwoClueGiverId: clueGiverTwoId
      });
      await Promise.all(players.map((player) => setPlayerPrivateState(roomId, player.id, "none", {})));
      await Promise.all([
        setPlayerPrivateState(roomId, clueGiverOneId, "revolver", {
          role: "clue-giver", secret_word: validatedRound.secretWord, team_order: 1
        }),
        setPlayerPrivateState(roomId, clueGiverTwoId, "revolver", {
          role: "clue-giver", secret_word: validatedRound.secretWord, team_order: 2
        })
      ]);
      const persisted = await createPersistedRevolverRound(roomId, {
        teamOneId: revolverTeamOneId,
        teamTwoId: revolverTeamTwoId,
        clueGiverOneId,
        clueGiverTwoId,
        secretWord: validatedRound.secretWord
      });
      setRevolverRound(persisted);
      setRevolverSecretWord("");
      setRevolverGuessInput("");
      await refresh();
      setNotice("Rewolwer przygotowany. Hasło otrzymali wyłącznie podpowiadający; drużyny grają na zmianę.");
    } catch (error) {
      await Promise.all(players.map((player) =>
        setPlayerPrivateState(roomId, player.id, "none", {}).catch(() => undefined)
      ));
      setNotice(error instanceof Error ? error.message : "Nie udało się przygotować Rewolweru.");
    } finally {
      setPending(false);
    }
  }

  async function submitRevolverAttempt() {
    if (!revolverRound || revolverRound.status !== "running" || !revolverGuessInput.trim()) return;
    setPending(true);
    try {
      const result = await submitPersistedRevolverGuess(revolverRound.id, revolverRound.revision, revolverGuessInput);
      setRevolverGuessInput("");
      if (result.correct) {
        await Promise.all([
          setPlayerPrivateState(roomId, revolverRound.clue_giver_one_id, "none", {}),
          setPlayerPrivateState(roomId, revolverRound.clue_giver_two_id, "none", {})
        ]);
      }
      await refresh();
      if (result.correct) {
        const winningTeam = teams.find((team) => team.id === result.winner_team_id)?.name ?? "Drużyna";
        setNotice(`Rewolwer: ${winningTeam} odgadła hasło i wygrywa rundę.`);
      } else {
        const nextTeamId = result.active_team_index === 0 ? revolverRound.team_one_id : revolverRound.team_two_id;
        const nextTeam = teams.find((team) => team.id === nextTeamId)?.name ?? "Druga drużyna";
        setNotice(`Nie trafiono. Teraz próbuje: ${nextTeam}.`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć próby.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Rewolwer zmienił się na innym ekranie. Pobrano najnowszy stan.");
      } else setNotice(message);
    } finally {
      setPending(false);
    }
  }

  async function prepareMerlinTurn() {
    if (!merlinTeamId || !merlinDescriberId || !merlinGuesserId || merlinDescriberId === merlinGuesserId) {
      setNotice("Wybierz drużynę, opisującego i inną osobę zgadującą.");
      return;
    }

    setPending(true);
    try {
      await createMerlinTurn(roomId, merlinTeamId, merlinDescriberId, merlinGuesserId, merlinTimerDurationMs);
      await refresh();
      setNotice("Tura Merlin, Monro przygotowana. Uruchom minutnik, gdy para będzie gotowa.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się przygotować tury.");
    } finally {
      setPending(false);
    }
  }

  async function performMerlinTurnAction(action: MerlinTurnAction) {
    if (!activeMerlinTurn) return;
    if (action === "complete" && !window.confirm("Zakończyć tę turę?")) return;
    setPending(true);
    try {
      await transitionMerlinTurn(activeMerlinTurn.id, action, activeMerlinTurn.revision);
      await refresh();
      setNotice(
        action === "start" ? "Minutnik wystartował. Opisujący może pobrać pierwszą kartę."
          : action === "pause" ? "Minutnik wstrzymany."
          : action === "resume" ? "Minutnik wznowiony."
          : "Tura zakończona."
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się zmienić stanu tury.";
      if (message.includes("REVISION_CONFLICT")) {
        await refresh();
        setNotice("Tura zmieniła się na innym ekranie. Pobrano najnowszy stan.");
      } else {
        setNotice(message);
      }
    } finally {
      setPending(false);
    }
  }

  async function drawMerlinCard() {
    if (!activeMerlinTurn) return;
    const describerPlayerId = activeMerlinTurn.describer_player_id;
    if (!describerPlayerId) {
      setNotice("Opisujący opuścił pokój. Przygotuj nową turę.");
      return;
    }
    setPending(true);
    setNotice("AI wymyśla nową postać i trzy zakazane słowa...");
    try {
      const result = await generateMerlinCardForPlayer(
        roomId,
        describerPlayerId,
        activeMerlinTurn.id
      );
      setMerlinGeneratedCount(result.generated_count);
      await refresh();
      setNotice(
        `AI wysłało nową kartę na prywatny ekran ${result.recipient_nickname}. W tej sesji powstało już ${result.generated_count} unikalnych kart.`
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się wygenerować karty AI.");
    } finally {
      setPending(false);
    }
  }

  async function adjudicateMerlinCard(outcome: MerlinCardOutcome) {
    if (!activeMerlinTurn) return;
    const turnId = activeMerlinTurn.id;
    const describerPlayerId = activeMerlinTurn.describer_player_id;
    setPending(true);
    let cardResolved = false;
    try {
      const result = await resolveMerlinCard(turnId, activeMerlinTurn.revision, outcome);
      cardResolved = true;
      const label = outcome === "correct" ? "Poprawna odpowiedź" : outcome === "foul" ? "Zakazane słowo" : "Pas";
      setNotice(`${label}: ${result.delta > 0 ? "+" : ""}${result.delta} pkt. Wynik drużyny: ${result.score}. AI przygotowuje następną kartę...`);

      if (!describerPlayerId) throw new Error("Opisujący opuścił pokój. Przygotuj nową turę.");

      const nextCard = await generateMerlinCardForPlayer(roomId, describerPlayerId, turnId);
      setMerlinGeneratedCount(nextCard.generated_count);
      await refresh();
      setNotice(`${label}: ${result.delta > 0 ? "+" : ""}${result.delta} pkt. Następna karta jest już na prywatnym ekranie opisującego.`);
    } catch (error) {
      await refresh().catch(() => undefined);
      const message = error instanceof Error ? error.message : "Nie udało się rozliczyć karty.";
      if (message.includes("REVISION_CONFLICT")) {
        setNotice("Stan tury zmienił się na innym ekranie. Nie naliczono punktów drugi raz.");
      } else if (cardResolved && message.includes("TIMER_EXPIRED")) {
        setNotice("Karta została rozliczona, ale czas minął przed wygenerowaniem następnej. Tura zostanie zakończona.");
      } else if (cardResolved) {
        setNotice(`Karta została rozliczona, ale AI nie przygotowało następnej. ${message} Możesz ponowić generowanie.`);
      } else {
        setNotice(message);
      }
    } finally {
      setPending(false);
    }
  }

  async function changeScore(teamId: string, delta: number) {
    setPending(true);
    try {
      await adjustTeamScore(roomId, teamId, delta, scoreReason);
      await refresh();
      setNotice(`Wynik skorygowany o ${delta > 0 ? "+" : ""}${delta} pkt.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zmienić wyniku.");
    } finally {
      setPending(false);
    }
  }

  async function undoScoreEvent(event: ScoreEvent) {
    const teamId = event.public_payload.team_id;
    const delta = event.public_payload.delta;

    if (!teamId || typeof delta !== "number") {
      setNotice("Nie można cofnąć tego wpisu wyniku.");
      return;
    }

    setPending(true);
    try {
      await adjustTeamScore(
        roomId,
        teamId,
        -delta,
        `Cofnięcie: ${event.public_payload.reason ?? "korekta prowadzącego"}`,
        event.id
      );
      await refresh();
      setNotice("Korekta została cofnięta. Historia pozostała w dzienniku.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się cofnąć korekty.");
    } finally {
      setPending(false);
    }
  }

  async function saveCompetitionSelection() {
    setPending(true);
    try {
      const saved = await setRoomCompetitions(roomId, selectedCompetitionKeys);
      setSelectedCompetitionKeys(saved);
      await refresh();
      setNotice("Lista konkurencji na ten wieczór została zapisana.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zapisać wyboru konkurencji.");
    } finally { setPending(false); }
  }

  async function changeStatus(status: RoomPublicState["status"]) {
    setPending(true);
    try {
      await setRoomStatus(roomId, status);
      await refresh();
      setNotice(`Status pokoju: ${STATUS_LABELS[status]}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się zmienić statusu.");
    } finally {
      setPending(false);
    }
  }

  function describeRoomEvent(event: RoomEvent): string {
    const payload = event.public_payload;
    const nickname = typeof payload.nickname === "string" ? payload.nickname : "Uczestnik";

    if (event.event_type === "player_joined") return `${nickname} dołączył do pokoju.`;
    if (event.event_type === "player_removed") return `${nickname} został usunięty przez prowadzącego.`;
    if (event.event_type === "player_left") return `${nickname} opuścił pokój.`;
    if (event.event_type === "player_team_changed") {
      const team = teams.find((item) => item.id === payload.team_id);
      return team ? `${nickname} → ${team.name}.` : `${nickname}: zmiana przydziału drużyny.`;
    }
    if (event.event_type === "room_status_changed") {
      const status = typeof payload.status === "string" ? payload.status : "zmieniony";
      return `Status pokoju: ${STATUS_LABELS[status as keyof typeof STATUS_LABELS] ?? status}.`;
    }
    if (event.event_type === "room_configuration_changed") return "Zaktualizowano ustawienia wieczoru.";
    if (event.event_type === "score_adjusted") {
      const delta = typeof payload.delta === "number" ? payload.delta : 0;
      const team = teams.find((item) => item.id === payload.team_id);
      return `${team?.name ?? "Drużyna"}: ${delta > 0 ? "+" : ""}${delta} pkt.`;
    }
    if (event.event_type === "nerd_round_prepared") {
      const first = teams.find((team) => team.id === payload.team_one_id)?.name ?? "Drużyna 1";
      const second = teams.find((team) => team.id === payload.team_two_id)?.name ?? "Drużyna 2";
      return `Gra Nerda: ${first} kontra ${second}. Pytanie: ${String(payload.question ?? "")}`;
    }
    if (event.event_type === "nerd_answer_resolved") {
      const activeIndex = payload.active_team_index === 1 ? 1 : 0;
      const team = teams.find((item) => item.id === (activeIndex === 0 ? payload.team_one_id : payload.team_two_id));
      return payload.accepted === true
        ? `Gra Nerda: poprawna odpowiedź. Ruch przechodzi na ${team?.name ?? "drugą drużynę"}.`
        : `Gra Nerda: odpowiedź niezaliczona. Zegar ${team?.name ?? "aktywnej drużyny"} nadal biegnie.`;
    }
    if (event.event_type === "nerd_round_completed") {
      const team = teams.find((item) => item.id === payload.winner_team_id);
      return `Gra Nerda zakończona — wygrywa ${team?.name ?? "drużyna"}.`;
    }
    if (event.event_type === "revolver_round_prepared") {
      const first = teams.find((team) => team.id === payload.team_one_id)?.name ?? "Drużyna 1";
      const second = teams.find((team) => team.id === payload.team_two_id)?.name ?? "Drużyna 2";
      return `Rewolwer przygotowany: ${first} kontra ${second}. Hasło wysłano podpowiadającym.`;
    }
    if (event.event_type === "revolver_attempt_missed") {
      const activeIndex = payload.active_team_index === 1 ? 1 : 0;
      const team = teams.find((item) => item.id === (activeIndex === 0 ? payload.team_one_id : payload.team_two_id));
      return `Rewolwer: kolejna próba przechodzi na ${team?.name ?? "drugą drużynę"}.`;
    }
    if (event.event_type === "revolver_round_completed") {
      const team = teams.find((item) => item.id === payload.winner_team_id);
      const attempts = typeof payload.attempt_count === "number" ? payload.attempt_count : 0;
      return `Rewolwer wygrany przez ${team?.name ?? "drużynę"} po ${attempts} próbach.`;
    }
    if (event.event_type === "usta_usta_word_guessed") {
      const team = teams.find((item) => item.id === payload.team_id);
      return `${team?.name ?? "Drużyna"}: +1 pkt za słowo Usta Usta.`;
    }
    if (event.event_type === "usta_usta_round_completed") {
      const team = teams.find((item) => item.id === payload.team_id);
      const score = typeof payload.score === "number" ? payload.score : 0;
      const total = typeof payload.total_words === "number" ? payload.total_words : 0;
      return `Usta Usta zakończone — ${team?.name ?? "Drużyna"}: ${score}/${total} słów.`;
    }
    if (event.event_type === "usta_usta_round_prepared") {
      const guesser = players.find((player) => player.id === payload.guesser_player_id)?.nickname ?? "Zgadujący";
      const mouther = players.find((player) => player.id === payload.mouther_player_id)?.nickname ?? "Pokazujący";
      const wordCount = typeof payload.word_count === "number" ? payload.word_count : 0;
      return `Usta Usta: ${guesser} zgaduje, ${mouther} pokazuje. ${wordCount} słów.`;
    }
    if (event.event_type === "merlin_turn_created") {
      const describer = typeof payload.describer_nickname === "string" ? payload.describer_nickname : "Opisujący";
      const guesser = typeof payload.guesser_nickname === "string" ? payload.guesser_nickname : "Zgadujący";
      return `Para do gry: ${describer} opisuje, ${guesser} zgaduje.`;
    }
    if (event.event_type === "merlin_card_resolved") {
      const delta = typeof payload.delta === "number" ? payload.delta : 0;
      const outcome = payload.outcome === "correct" ? "Odgadnięta" : payload.outcome === "foul" ? "Tabu" : "Pas";
      return `${outcome}: ${delta > 0 ? "+" : ""}${delta} pkt (punktacja robocza).`;
    }
    if (event.event_type.startsWith("merlin_turn_")) {
      return `Stan tury Merlin, Monro: ${String(payload.status ?? event.event_type.replace("merlin_turn_", ""))}.`;
    }
    if (event.event_type === "merlin_card_dealt" || event.event_type === "merlin_ai_card_generated") {
      const recipient = typeof payload.recipient_nickname === "string" ? payload.recipient_nickname : "Opisujący";
      const count = typeof payload.generated_count === "number" ? payload.generated_count : null;
      return count !== null
        ? `${recipient} otrzymał nową kartę wygenerowaną przez AI. Łącznie: ${count}.`
        : `${recipient} otrzymał prywatną kartę.`;
    }
    if (event.event_type === "competition_run_created") {
      return `Przygotowano ${String(payload.competition_key ?? "konkurencję")} — zasady ${String(payload.rules_version ?? "")}.`;
    }
    if (event.event_type === "turn_advanced") {
      const nextPlayer = players.find((player) => player.id === payload.to_player_id);
      return `Kolej przechodzi na ${nextPlayer?.nickname ?? "następnego gracza"}.`;
    }
    if (event.event_type === "run_aborted") {
      return typeof payload.reason === "string" ? payload.reason : "Prowadzący przerwał konkurencję.";
    }
    if (event.event_type.startsWith("run_")) {
      return `Status przebiegu: ${String(payload.status ?? "zmieniony")}.`;
    }
    return EVENT_LABELS[event.event_type] ?? "Zdarzenie w pokoju.";
  }

  async function copyText(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(successMessage);
    } catch {
      setNotice("Przeglądarka zablokowała kopiowanie. Zaznacz tekst ręcznie.");
    }
  }

  const graNaPUsedClueGiverIds = new Set(roomEvents
    .filter((event) => event.event_type === "gra_na_p_round_prepared")
    .map((event) => event.public_payload.clue_giver_id)
    .filter((id): id is string => typeof id === "string"));
  const unassignedCount = players.filter((player) => !player.team_id).length;
  const canStart = players.length >= 2 && unassignedCount === 0;
  const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/join` : "/join";
  const joinUrlWithPin = pin ? `${joinUrl}?pin=${encodeURIComponent(pin)}` : joinUrl;
  const studioUrl = `/studio/${roomId}${studioKey ? `#${studioKey}` : ""}`;
  const studioUrlAbsolute = typeof window !== "undefined"
    ? `${window.location.origin}${studioUrl}`
    : studioUrl;

  return (
    <main className="room-app">
      <header className="room-topbar">
        <a className="brand" href="/">
          <span className="brand-mark">ZP</span>
          <span className="brand-copy">
            <strong>ZERO PRESJI</strong>
            <small>CONTROL ROOM</small>
          </span>
        </a>
        <div className="room-top-actions">
          <a className="button button-secondary" href={studioUrl} target="_blank" rel="noreferrer">
            Otwórz Studio TV ↗
          </a>
          <button className="button button-secondary" type="button" onClick={() => void copyText(studioUrlAbsolute, "Link do ekranu TV skopiowany.")}>
            Kopiuj link TV
          </button>
          <span className="live-indicator"><i /> ONLINE</span>
        </div>
      </header>

      <section className="room-hero">
        <div>
          <p className="eyebrow">PANEL PROWADZĄCEGO / SESJA</p>
          <h1>Control <em>Room</em></h1>
          <p>Kontrolujesz skład, drużyny i przebieg wieczoru. Ekran TV aktualizuje się na żywo.</p>
        </div>
        <div className="room-status-card">
          <small>STATUS SESJI</small>
          <strong>{room ? STATUS_LABELS[room.status] : "Ładowanie..."}</strong>
          <span>{room ? `${players.length} / ${room.max_players} uczestników` : "Pobieranie danych pokoju"}</span>
        </div>
      </section>

      <div className="room-layout">
        <section className="room-main-column">
          <div className="panel">
            <div className="room-panel-heading">
              <div><p className="eyebrow">PROGRAM WIECZORU</p><h2>Wybierz konkurencje</h2></div>
              <span className="panel-counter">{selectedCompetitionKeys.length} / {competitionCatalog.length}</span>
            </div>
            <p className="room-hint">Zaznacz gry zaplanowane na ten wieczór. Wybór zapisuje się w pokoju i jest wspólny dla Control Room oraz Studio TV. To plan programu — pełne sterowanie poszczególnymi konkurencjami jest wdrażane etapami.</p>
            <div className="engine-locked-games">
              {competitionCatalog.map((item) => (
                <label className="engine-locked-game" key={item.key} style={{ display: "flex", gap: "12px", alignItems: "flex-start", cursor: "pointer" }}>
                  <input type="checkbox" checked={selectedCompetitionKeys.includes(item.key)}
                    disabled={pending || room?.status !== "lobby" || Boolean(activeRun)}
                    onChange={(event) => setSelectedCompetitionKeys((current) => event.target.checked ? [...current, item.key] : current.filter((key) => key !== item.key))} />
                  <span><strong>{item.title}</strong><small>{item.summary}</small><small>{item.researchStatus === "verified" ? "ZWERYFIKOWANA" : "ZASADY W TRAKCIE DOMYKANIA"}</small></span>
                </label>
              ))}
            </div>
            <div className="engine-abort-controls">
              <button className="button button-launch" type="button" disabled={pending || room?.status !== "lobby" || Boolean(activeRun) || selectedCompetitionKeys.length === 0} onClick={() => void saveCompetitionSelection()}>
                Zapisz wybór konkurencji <span>→</span>
              </button>
              {room?.status !== "lobby" && <small>Wybór jest zablokowany po rozpoczęciu show.</small>}
            </div>
          </div>
          <div className="panel room-pin-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">KOD DOŁĄCZENIA</p>
                <h2>Zapraszaj ekipę</h2>
              </div>
              <span className="room-secure-label">PIN POKOJU</span>
            </div>
            {pin ? (
              <div className="room-pin-row">
                <strong className="room-pin">{pin}</strong>
                <button className="button button-primary" type="button" onClick={() => void copyText(pin, "PIN skopiowany.")}>
                  Kopiuj PIN
                </button>
              </div>
            ) : (
              <p className="room-warning">
                PIN jest pokazywany tylko po utworzeniu pokoju w tej karcie przeglądarki. Baza przechowuje wyłącznie jego skrót.
              </p>
            )}
            {pin && (
              <div className="room-qr-row">
                <div className="room-qr-code">
                  <QRCodeSVG
                    value={joinUrlWithPin}
                    size={132}
                    bgColor="#ffffff"
                    fgColor="#10110c"
                    level="M"
                    marginSize={3}
                    title="Kod QR do dołączenia do Zero Presji Show"
                  />
                </div>
                <div className="room-qr-copy">
                  <strong>Zeskanuj i dołącz</strong>
                  <p>Kod QR otworzy stronę dołączania z automatycznie wpisanym PIN-em.</p>
                  <button className="text-button" type="button" onClick={() => void copyText(joinUrlWithPin, "Link z PIN-em skopiowany.")}>
                    Kopiuj link z PIN-em
                  </button>
                </div>
              </div>
            )}
            <div className="room-invite-row">
              <span>Adres dołączenia: <strong>{joinUrl}</strong></span>
              <button className="text-button" type="button" onClick={() => void copyText(joinUrlWithPin, "Link dołączania skopiowany.")}>
                Kopiuj link
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">LISTA UCZESTNIKÓW</p>
                <h2>Gracze i drużyny</h2>
              </div>
              <div className="room-roster-actions">
                <span className="panel-counter">{players.length.toString().padStart(2, "0")} / {room?.max_players ?? "—"}</span>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={pending || players.length === 0 || room?.status !== "lobby"}
                  onClick={() => void randomizeTeams()}
                >⤨ Losuj drużyny</button>
              </div>
            </div>

            {loading ? (
              <div className="room-empty">Ładowanie lobby...</div>
            ) : players.length === 0 ? (
              <div className="room-empty">
                <strong>Jeszcze nikogo tu nie ma.</strong>
                <p>Udostępnij PIN lub link. Uczestnicy pojawią się na tej liście po dołączeniu.</p>
              </div>
            ) : (
              <div className="room-player-table">
                {players.map((player, index) => (
                  <div className="room-player-line" key={player.id}>
                    <span className="player-number">{String(index + 1).padStart(2, "0")}</span>
                    <span className="player-avatar">{player.nickname.slice(0, 1).toUpperCase()}</span>
                    <strong>{player.nickname}</strong>
                    <select
                      aria-label={`Drużyna gracza ${player.nickname}`}
                      value={player.team_id ?? ""}
                      disabled={pending || room?.status !== "lobby"}
                      onChange={(event) => void changeTeam(player.id, event.target.value)}
                    >
                      <option value="">Bez drużyny</option>
                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>{team.name}</option>
                      ))}
                    </select>
                    <button
                      className="room-remove-player"
                      type="button"
                      disabled={pending}
                      onClick={() => void removePlayer(player)}
                      aria-label={`Usuń gracza ${player.nickname}`}
                      title="Usuń uczestnika"
                    >×</button>
                  </div>
                ))}
              </div>
            )}
            <div className="room-team-summary">
              {teams.map((team, index) => (
                <div className="team-card" key={team.id}>
                  <span className={`team-dot team-dot-${index + 1}`} />
                  <div className="team-card-copy">
                    <strong>{team.name}</strong>
                    <small>{players.filter((player) => player.team_id === team.id).length} graczy</small>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">WYNIK / DZIENNIK ZDARZEŃ</p>
                <h2>Tablica wyników</h2>
              </div>
            </div>
            <label className="score-reason-label" htmlFor="score-reason">Powód korekty (zapisany w historii)</label>
            <input
              id="score-reason"
              className="score-reason-input"
              value={scoreReason}
              maxLength={160}
              onChange={(event) => setScoreReason(event.target.value)}
              placeholder="Np. poprawka po decyzji prowadzącego"
              disabled={pending}
            />
            <div className="scoreboard-control-list">
              {teams.map((team, index) => {
                const teamScore = scores.find((score) => score.team_id === team.id)?.score ?? 0;
                return (
                  <div className="scoreboard-control-row" key={team.id}>
                    <span className={`team-dot team-dot-${index + 1}`} />
                    <strong>{team.name}</strong>
                    <output>{teamScore}</output>
                    <button
                      type="button"
                      aria-label={`Odejmij punkt drużynie ${team.name}`}
                      disabled={pending || teamScore <= 0 || !scoreReason.trim()}
                      onClick={() => void changeScore(team.id, -1)}
                    >−</button>
                    <button
                      type="button"
                      aria-label={`Dodaj punkt drużynie ${team.name}`}
                      disabled={pending || !scoreReason.trim()}
                      onClick={() => void changeScore(team.id, 1)}
                    >+</button>
                  </div>
                );
              })}
            </div>
            <div className="score-event-list">
              <div className="score-event-heading">
                <strong>Ostatnie korekty</strong>
                <span>{scoreEvents.length} wpisów</span>
              </div>
              {scoreEvents.length === 0 ? (
                <p className="room-hint">Historia punktów jest na razie pusta.</p>
              ) : (
                scoreEvents.map((event) => {
                  const teamName = teams.find((team) => team.id === event.public_payload.team_id)?.name ?? "Drużyna";
                  const delta = event.public_payload.delta ?? 0;
                  const wasReversed = scoreEvents.some(
                    (candidate) => candidate.public_payload.reverses_event_id === event.id
                  );
                  const canUndo = !event.public_payload.reverses_event_id && !wasReversed;
                  return (
                    <div className="score-event-row" key={event.id}>
                      <div>
                        <strong>{teamName} · {delta > 0 ? "+" : ""}{delta} pkt</strong>
                        <small>{event.public_payload.reason ?? "Bez opisu"}</small>
                      </div>
                      {wasReversed ? (
                        <span className="score-reversed-label">Cofnięto</span>
                      ) : canUndo ? (
                        <button
                          className="text-button"
                          type="button"
                          disabled={pending}
                          onClick={() => void undoScoreEvent(event)}
                        >Cofnij</button>
                      ) : (
                        <span className="score-reversed-label">Korekta</span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">GAME ENGINE / STAN GRY</p>
                <h2>Aktywna konkurencja</h2>
              </div>
              <span className="panel-counter">
                {launchableCompetitions.length > 0 ? `${launchableCompetitions.length} VERIFIED` : "RESEARCH"}
              </span>
            </div>
            {activeRun ? (
              <>
                <div className="engine-run-heading">
                  <strong>{activeRun.phase_label}</strong>
                  <span>{activeRun.status.toUpperCase()}</span>
                </div>
                <div className="engine-timer">
                  <small>POZOSTAŁY CZAS</small>
                  <strong>{formatRemainingTime(getPersistedRemainingMs(activeRun, clockNow + clockOffsetMs))}</strong>
                </div>
                {activeRun.status === "ready" && (
                  <div className="engine-run-controls">
                    <button className="button button-launch" type="button" disabled={pending} onClick={() => void performRunAction("start")}>
                      Rozpocznij konkurencję <span>→</span>
                    </button>
                  </div>
                )}
                {activeRun.status === "running" && (
                  <div className="engine-run-controls">
                    <button className="button button-secondary" type="button" disabled={pending} onClick={() => void performRunAction("pause")}>
                      Pauza
                    </button>
                    {activeRun.turn_order.length > 1 && (
                      <button className="button button-secondary" type="button" disabled={pending} onClick={() => void performRunAction("advance_turn")}>
                        Następny gracz →
                      </button>
                    )}
                    <button className="button button-primary" type="button" disabled={pending} onClick={() => void performRunAction("complete")}>
                      Zakończ
                    </button>
                  </div>
                )}
                {activeRun.status === "paused" && (
                  <div className="engine-run-controls">
                    <button className="button button-launch" type="button" disabled={pending} onClick={() => void performRunAction("resume")}>
                      Wznów <span>→</span>
                    </button>
                    <button className="button button-primary" type="button" disabled={pending} onClick={() => void performRunAction("complete")}>
                      Zakończ
                    </button>
                  </div>
                )}
                {(activeRun.status === "ready" || activeRun.status === "running" || activeRun.status === "paused") && (
                  <div className="engine-abort-controls">
                    <input
                      value={runReason}
                      maxLength={160}
                      onChange={(event) => setRunReason(event.target.value)}
                      aria-label="Powód przerwania konkurencji"
                      placeholder="Powód przerwania"
                      disabled={pending}
                    />
                    <button className="button-danger" type="button" disabled={pending || !runReason.trim()} onClick={() => void performRunAction("abort")}>
                      Przerwij konkurencję
                    </button>
                  </div>
                )}
                <div className="room-setting"><span>Wersja zasad</span><strong>{activeRun.rules_version}</strong></div>
                <div className="room-setting"><span>Runda</span><strong>{activeRun.round_number}</strong></div>
                <div className="room-setting"><span>Faza</span><strong>{activeRun.phase_key}</strong></div>
                <div className="room-setting"><span>Rewizja stanu</span><strong>{activeRun.revision}</strong></div>
                {activeRun.active_turn_index !== null && (
                  <div className="room-setting">
                    <span>Aktualna kolej</span>
                    <strong>
                      {players.find((player) => player.id === activeRun.turn_order[activeRun.active_turn_index!])?.nickname ?? "Uczestnik"}
                    </strong>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="room-hint">
                  Nie ma aktywnego przebiegu. Dostępność konkurencji jest odczytywana z prywatnej listy w bazie — sam opis lub częściowe rozpoznanie nie wystarcza do uruchomienia gry.
                </p>
                <div className="engine-research-summary">
                  <strong>{launchableCompetitions.length}</strong>
                  <span>zweryfikowanych definicji włączonych w bazie</span>
                </div>
                {launchableCompetitions.length > 0 ? (
                  <div className="engine-locked-games">
                    {launchableCompetitions.map((item) => (
                      <div className="engine-locked-game" key={item.key}>
                        <span>{item.title}</span>
                        <small>{item.rules_version} · {item.implementation_key}</small>
                        <small>Źródło: {item.verification_reference}</small>
                      </div>
                    ))}
                    <p>Definicje są zatwierdzone po stronie bazy. Sterowanie właściwymi ekranami i punktacją konkurencji będzie dodawane osobno.</p>
                  </div>
                ) : (
                  <div className="engine-locked-games">
                    <strong>Na razie żadna gra nie jest dopuszczona.</strong>
                    {competitionCatalog.map((item) => (
                      <div className="engine-locked-game" key={item.key}>
                        <span>{item.title}</span>
                        <small>{item.researchStatus === "partially-understood" ? "CZĘŚCIOWO ROZPOZNANA" : "DO ZBADANIA"}</small>
                        {item.openQuestions.length > 0 && <small>Do ustalenia: {item.openQuestions[0]}</small>}
                      </div>
                    ))}
                    <p>Pełny katalog i pytania badawcze znajdują się w dokumentacji projektu.</p>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">GRA NA P / RUNDA PODPOWIADAJĄCEGO</p>
                <h2>Minuta na słowa zaczynające się na P</h2>
              </div>
              <span className="panel-counter">60 SEKUND NA GRACZA</span>
            </div>
            <p className="room-hint">Każdy gracz dostaje własną pełną minutę jako podpowiadający. Drużyna zgaduje jednowyrazowe hasła. Każde słowo w podpowiedzi musi zaczynać się na P. Jeśli pojawi się słowo spoza P, aktualne hasło przepada i jest zastępowane nowym — bez dodatkowej kary punktowej. Aplikacja liczy poprawnie odgadnięte hasła, ale nie dopisuje punktów do wyniku drużyny, dopóki punktacja nie zostanie potwierdzona.</p>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="gra-na-p-team">Drużyna</label>
                <select id="gra-na-p-team" className="merlin-turn-select" value={graNaPTeamId}
                  disabled={pending || graNaPRound?.status === "running"}
                  onChange={(event) => {
                    const id = event.target.value;
                    setGraNaPTeamId(id);
                    setGraNaPClueGiverId(players.find((player) => player.team_id === id && !graNaPUsedClueGiverIds.has(player.id))?.id ?? "");
                  }}>
                  <option value="">Wybierz drużynę</option>
                  {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="gra-na-p-clue-giver">Podpowiadający</label>
                <select id="gra-na-p-clue-giver" className="merlin-turn-select" value={graNaPClueGiverId}
                  disabled={pending || graNaPRound?.status === "running" || !graNaPTeamId}
                  onChange={(event) => setGraNaPClueGiverId(event.target.value)}>
                  <option value="">Wybierz gracza</option>
                  {players.filter((player) => player.team_id === graNaPTeamId).map((player) =>
                    <option key={player.id} value={player.id} disabled={graNaPUsedClueGiverIds.has(player.id)}>{player.nickname}{graNaPUsedClueGiverIds.has(player.id) ? " · minuta wykorzystana" : ""}</option>
                  )}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="gra-na-p-first-target">Pierwsze hasło (jedno słowo)</label>
                <input id="gra-na-p-first-target" className="merlin-turn-select" value={graNaPFirstTarget}
                  onChange={(event) => setGraNaPFirstTarget(event.target.value)} maxLength={120}
                  disabled={pending || graNaPRound?.status === "running"} placeholder="Np. Żółw" />
              </div>
            </div>
            {graNaPTeamId && players.filter((player) => player.team_id === graNaPTeamId).length > 0 &&
              players.filter((player) => player.team_id === graNaPTeamId).every((player) => graNaPUsedClueGiverIds.has(player.id)) && (
                <p className="room-hint">Każdy gracz tej drużyny wykorzystał już swoją minutę jako podpowiadający.</p>
              )}
            {graNaPRound?.status === "running" ? (
              <>
                <div className="room-setting">
                  <span>Pozostały czas</span>
                  <strong className="room-timer-value">
                    {formatRemainingTime(getGraNaPRemainingMs({
                      teamId: graNaPRound.team_id,
                      clueGiverId: graNaPRound.clue_giver_id,
                      targetWord: graNaPRound.target_word,
                      startedAt: Date.parse(graNaPRound.started_at),
                      durationMs: graNaPRound.duration_ms,
                      correctCount: graNaPRound.correct_count,
                      forfeitedCount: graNaPRound.forfeited_count,
                      attemptCount: graNaPRound.attempt_count,
                      status: "running",
                      completedAt: null
                    }, clockNow + clockOffsetMs))}
                  </strong>
                </div>
                <div className="room-setting">
                  <span>Podpowiada</span>
                  <strong>{players.find((player) => player.id === graNaPRound.clue_giver_id)?.nickname ?? "—"}</strong>
                </div>
                <div className="room-setting">
                  <span>Tajne hasło</span>
                  <strong>{graNaPRound.target_word}</strong>
                </div>
                <div className="room-setting">
                  <span>Wynik tury</span>
                  <strong>{graNaPRound.correct_count} zaliczone · {graNaPRound.forfeited_count} utracone</strong>
                </div>
                <div className="room-config-select">
                  <label htmlFor="gra-na-p-clue">Podpowiedź do sprawdzenia</label>
                  <input id="gra-na-p-clue" className="merlin-turn-select" value={graNaPClueText}
                    onChange={(event) => { setGraNaPClueText(event.target.value); setGraNaPClueValid(null); }}
                    disabled={pending} placeholder="Wpisz wszystkie słowa wypowiedziane w podpowiedzi" />
                </div>
                <div className="engine-run-controls">
                  <button className="button button-secondary" type="button" disabled={pending || !graNaPClueText.trim()}
                    onClick={() => void checkGraNaPClue()}>Sprawdź zasadę P</button>
                  {graNaPClueValid === true && <span className="room-hint">Podpowiedź poprawna — drużyna może zgadywać dalej.</span>}
                  {graNaPClueValid === false && <span className="room-hint">Zasada złamana — bieżące hasło przepada.</span>}
                </div>
                <div className="engine-run-controls">
                  <div className="room-config-select">
                    <label htmlFor="gra-na-p-next-target">Następne hasło (jedno słowo)</label>
                    <input id="gra-na-p-next-target" className="merlin-turn-select" value={graNaPNextTarget}
                      onChange={(event) => setGraNaPNextTarget(event.target.value)} maxLength={120}
                      disabled={pending} placeholder="Nowe hasło" />
                  </div>
                  <button className="button button-launch" type="button"
                    disabled={pending || graNaPClueValid !== true || graNaPNextTarget.trim().split(/\s+/u).length !== 1}
                    onClick={() => void submitGraNaPResult("correct")}>Zgadnięto — następne hasło →</button>
                </div>
              </>
            ) : graNaPRound?.status === "completed" ? (
              <div className="room-setting">
                <span>Tura zakończona</span>
                <strong>{graNaPRound.correct_count} zaliczone · {graNaPRound.forfeited_count} utracone</strong>
              </div>
            ) : null}
            <button className="button button-launch" type="button"
              disabled={pending || room?.status !== "in_progress" || !graNaPTeamId || !graNaPClueGiverId || graNaPUsedClueGiverIds.has(graNaPClueGiverId) || !graNaPFirstTarget.trim() || graNaPFirstTarget.trim().split(/\s+/u).length !== 1 || graNaPRound?.status === "running" || bombaRound?.status === "running"}
              onClick={() => void prepareGraNaPRound()}>
              Uruchom minutę Gra na P <span>→</span>
            </button>
          </div>


          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading"><div><p className="eyebrow">SZPIEG / PYTANIA I PRÓBY</p><h2>Odkryj szpiega albo lokalizację</h2></div><span className="panel-counter">1 SZPIEG · BEZ ZEGARA</span></div>
            <p className="room-hint">Prowadzący zadaje pytania, a uczestnicy odpowiadają na głos. Szpieg może w dowolnym momencie zgadnąć lokalizację. Wskazanie podejrzanego odblokowuje się po ustalonej liczbie pytań (minimum 4). Każda próba kończy rozdanie: zwycięska drużyna dostaje 5 punktów.</p>
            {szpiegRound?.status === "running" ? <>
              <div className="room-setting"><span>Rozdanie</span><strong>#{szpiegRound.round_number} · {szpiegRound.player_ids.length} graczy</strong></div>
              <div className="room-setting"><span>Próg wskazania szpiega</span><strong>{szpiegRound.identification_min_questions} pytań</strong></div>
              <div className="room-setting"><span>Zadane pytania</span><strong>{roomEvents.filter((event) => event.event_type === "szpieg_activity" && event.public_payload.round_number === szpiegRound.round_number && event.public_payload.action_type === "question").length}</strong></div>
              <div className="room-config-select"><label htmlFor="szpieg-action-type">Co zapisujemy?</label>
                <select id="szpieg-action-type" className="merlin-turn-select" value={szpiegActionType} disabled={pending} onChange={(event) => setSzpiegActionType(event.target.value as typeof szpiegActionType)}>
                  <option value="question">Pytanie prowadzącego</option><option value="answer">Odpowiedź uczestnika</option><option value="spy_guess">Próba szpiega — lokalizacja</option><option value="spy_identification">Próba gracza — kto jest szpiegiem?</option>
                </select>
              </div>
              <div className="room-config-select"><label htmlFor="szpieg-actor">Kto wykonuje akcję?</label>
                <select id="szpieg-actor" className="merlin-turn-select" value={szpiegActorId} disabled={pending} onChange={(event) => setSzpiegActorId(event.target.value)}>
                  <option value="">Wybierz gracza</option>{players.filter((player) => szpiegRound.player_ids.includes(player.id)).map((player) => <option key={player.id} value={player.id}>{player.nickname}</option>)}
                </select>
              </div>
              {szpiegActionType === "spy_identification" ? (
                <div className="room-config-select"><label htmlFor="szpieg-target">Kogo wskazuje drużyna jako szpiega?</label>
                  <select id="szpieg-target" className="merlin-turn-select" value={szpiegTargetPlayerId} disabled={pending || roomEvents.filter((event) => event.event_type === "szpieg_activity" && event.public_payload.round_number === szpiegRound.round_number && event.public_payload.action_type === "question").length < szpiegRound.identification_min_questions} onChange={(event) => setSzpiegTargetPlayerId(event.target.value)}>
                    <option value="">Wybierz podejrzanego</option>{players.filter((player) => szpiegRound.player_ids.includes(player.id)).map((player) => <option key={player.id} value={player.id}>{player.nickname}</option>)}
                  </select>
                </div>
              ) : (
                <><label className="score-reason-label" htmlFor="szpieg-action-content">{szpiegActionType === "question" ? "Treść pytania" : szpiegActionType === "answer" ? "Udzielona odpowiedź" : "Odgadywana lokalizacja"}</label>
                <input id="szpieg-action-content" className="score-reason-input" value={szpiegActionContent} onChange={(event) => setSzpiegActionContent(event.target.value)} maxLength={300} disabled={pending}
                  placeholder={szpiegActionType === "question" ? "Np. Co można tu robić?" : szpiegActionType === "answer" ? "Zapisz odpowiedź gracza" : "Wpisz lokalizację, którą podaje szpieg"} /></>
              )}
              <button className="button button-launch" type="button" disabled={pending || (szpiegActionType === "spy_identification" ? !szpiegActorId || !szpiegTargetPlayerId || roomEvents.filter((event) => event.event_type === "szpieg_activity" && event.public_payload.round_number === szpiegRound.round_number && event.public_payload.action_type === "question").length < szpiegRound.identification_min_questions : !szpiegActionContent.trim() || (szpiegActionType === "spy_guess" && !szpiegActorId))} onClick={() => void submitSzpiegActivity()}>{szpiegActionType === "spy_guess" ? "Rozlicz próbę szpiega" : szpiegActionType === "spy_identification" ? "Rozlicz wskazanie" : "Zapisz zdarzenie"} <span>→</span></button>
              <div className="room-setting"><span>Tajna lokalizacja · tylko prowadzący</span><strong>{szpiegRound.location}</strong></div>
              <div className="room-setting"><span>Szpieg · tylko prowadzący</span><strong>{players.find((player) => player.id === szpiegRound.spy_player_id)?.nickname ?? "Gracz"}</strong></div>
              <div className="room-setting"><span>Przebieg rundy</span><strong>{roomEvents.filter((event) => event.event_type === "szpieg_activity" && event.public_payload.round_number === szpiegRound.round_number).length} zdarzeń</strong></div>
              <div className="room-event-list">{roomEvents.filter((event) => event.event_type === "szpieg_activity" && event.public_payload.round_number === szpiegRound.round_number).slice().reverse().map((event) => {
                const payload = event.public_payload;
                const action = payload.action_type === "question" ? "PYTANIE" : payload.action_type === "answer" ? "ODPOWIEDŹ" : payload.action_type === "spy_guess" ? "STRZAŁ SZPIEGA" : "WSKAZANIE SZPIEGA";
                return <div className="room-event-row" key={event.id}><strong>{action} · {typeof payload.actor_nickname === "string" ? payload.actor_nickname : "PROWADZĄCY"}</strong><span>{typeof payload.content === "string" ? payload.content : ""}</span></div>;
              })}</div>
              <button className="button button-secondary" type="button" disabled={pending} onClick={() => void finishSzpiegRound()}>Zakończ rozdanie i ujawnij karty</button>
            </> : szpiegRound?.status === "completed" ? <>
              <div className="room-setting"><span>Szpieg</span><strong>{players.find((player) => player.id === szpiegRound.spy_player_id)?.nickname ?? "—"}</strong></div>
              <div className="room-setting"><span>Tajna lokalizacja</span><strong>{szpiegRound.location}</strong></div>
              <p className="room-hint">Rozdanie zakończone. W kolejnym losowaniu szpiegiem może zostać ta sama osoba.</p>
            </> : <>
              <div className="room-config-select"><label htmlFor="szpieg-identification-threshold">Po ilu pytaniach można wskazywać szpiega? (minimum 4)</label>
                <input id="szpieg-identification-threshold" type="number" min={4} max={30} className="merlin-turn-select" value={szpiegIdentificationMinQuestions} disabled={pending || room?.status !== "in_progress"} onChange={(event) => setSzpiegIdentificationMinQuestions(Number(event.target.value))} /></div>
              <label className="score-reason-label" htmlFor="szpieg-location">Tajna lokalizacja / hasło</label>
              <input id="szpieg-location" className="merlin-turn-select" value={szpiegLocation} disabled={pending || room?.status !== "in_progress"} onChange={(event) => setSzpiegLocation(event.target.value)} placeholder="Np. lotnisko" maxLength={200} />
              <button className="button button-launch" type="button" disabled={pending || room?.status !== "in_progress" || !szpiegLocation.trim() || players.filter((player) => player.team_id).length < 2} onClick={() => void prepareSzpiegRound()}>Rozdaj tajne karty <span>→</span></button>
            </>}
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">CICHO TAM / POKAZYWANIE</p>
                <h2>Pokazuj hasło — bez słów i rysowania</h2>
              </div>
              <span className="panel-counter">60 SEKUND NA OSOBĘ</span>
            </div>
            <p className="room-hint">Jedna osoba pokazuje hasło wyłącznie ruchem i odgrywaniem. Nie mówi, nie wydaje dźwięków i nie rysuje. Drużyna zgaduje. Za każde odgadnięte hasło drużyna otrzymuje 1 punkt. Po trafieniu prowadzący podaje kolejne hasło, a minuta biegnie dalej. Minuta na osobę i punktacja są adaptacją opartą na materiale odcinka #16.</p>
            <div className="engine-run-controls">
              <div className="room-config-select"><label htmlFor="cicho-team">Drużyna</label>
                <select id="cicho-team" className="merlin-turn-select" value={cichoTamTeamId} disabled={pending || cichoTamRound?.status === "running"} onChange={(event) => { const id=event.target.value; setCichoTamTeamId(id); setCichoTamActorId(players.find((p)=>p.team_id===id)?.id ?? ""); }}>
                  <option value="">Wybierz drużynę</option>{teams.map((team)=><option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </div>
              <div className="room-config-select"><label htmlFor="cicho-actor">Osoba pokazująca</label>
                <select id="cicho-actor" className="merlin-turn-select" value={cichoTamActorId} disabled={pending || cichoTamRound?.status === "running" || !cichoTamTeamId} onChange={(event)=>setCichoTamActorId(event.target.value)}>
                  <option value="">Wybierz gracza</option>{players.filter((p)=>p.team_id===cichoTamTeamId).map((p)=><option key={p.id} value={p.id}>{p.nickname}</option>)}
                </select>
              </div>
              <div className="room-config-select"><label htmlFor="cicho-first">Pierwsze hasło / fraza</label>
                <input id="cicho-first" className="merlin-turn-select" value={cichoTamFirstTarget} onChange={(event)=>setCichoTamFirstTarget(event.target.value)} maxLength={200} disabled={pending || cichoTamRound?.status === "running"} placeholder="Np. Czerwony Kapturek" />
              </div>
            </div>
            {cichoTamRound?.status === "running" ? <>
              <div className="room-setting"><span>Pozostały czas</span><strong className="room-timer-value">{formatRemainingTime(Math.max(0,cichoTamRound.duration_ms-Math.max(0,clockNow+clockOffsetMs-Date.parse(cichoTamRound.started_at))))}</strong></div>
              <div className="room-setting"><span>Pokazuje</span><strong>{players.find((p)=>p.id===cichoTamRound.actor_player_id)?.nickname ?? "—"}</strong></div>
              <div className="room-setting"><span>Odgadnięte hasła</span><strong>{cichoTamRound.correct_count} pkt</strong></div>
              <div className="room-config-select"><label htmlFor="cicho-next">Następne hasło po poprawnej odpowiedzi</label>
                <input id="cicho-next" className="merlin-turn-select" value={cichoTamNextTarget} onChange={(event)=>setCichoTamNextTarget(event.target.value)} maxLength={200} disabled={pending} placeholder="Wpisz kolejne hasło lub frazę" />
              </div>
              <button className="button button-launch" type="button" disabled={pending || !cichoTamNextTarget.trim()} onClick={()=>void submitCichoTamTarget()}>Zgadnięto — +1 pkt, następne hasło →</button>
            </> : cichoTamRound?.status === "completed" ? <div className="room-setting"><span>Tura zakończona</span><strong>{cichoTamRound.correct_count} pkt</strong></div> : null}
            <button className="button button-launch" type="button" disabled={pending || room?.status !== "in_progress" || !cichoTamTeamId || !cichoTamActorId || !cichoTamFirstTarget.trim() || cichoTamRound?.status === "running" || bombaRound?.status === "running"} onClick={()=>void prepareCichoTamRound()}>
              Uruchom minutę Cicho tam <span>→</span>
            </button>
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">BOMBA / FINAŁ PROGRAMU</p>
                <h2>Przekazuj bombę — nie zatrzymuj zegara</h2>
              </div>
              <span className="panel-counter">60 SEK. + PRZEWAGA</span>
            </div>
            <p className="room-hint">Czas finału: 60 sekund plus różnica punktów z wcześniejszych konkurencji. Każda drużyna ma parę: opisujący i zgadujący. Hasło ma dwa słowa; opisujący może mówić, pokazywać i używać dźwięków, ale nie może wypowiedzieć żadnego słowa z hasła. Po poprawnej odpowiedzi bomba przechodzi do drugiej drużyny i pojawia się kolejne hasło. Nie ma pasowania ani dodatkowej listy słów zakazanych.</p>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="bomba-team-one">Drużyna 1</label>
                <select id="bomba-team-one" className="merlin-turn-select" value={bombaTeamOneId}
                  disabled={pending || bombaRound?.status === "running"}
                  onChange={(event) => {
                    const id = event.target.value;
                    setBombaTeamOneId(id);
                    const members = players.filter((player) => player.team_id === id);
                    setBombaDescriberOneId(members[0]?.id ?? "");
                    setBombaGuesserOneId(members[1]?.id ?? "");
                    if (id === bombaTeamTwoId) {
                      const other = teams.find((team) => team.id !== id)?.id ?? "";
                      setBombaTeamTwoId(other);
                      const otherMembers = players.filter((player) => player.team_id === other);
                      setBombaDescriberTwoId(otherMembers[0]?.id ?? "");
                      setBombaGuesserTwoId(otherMembers[1]?.id ?? "");
                    }
                  }}>
                  <option value="">Wybierz drużynę</option>
                  {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="bomba-team-two">Drużyna 2</label>
                <select id="bomba-team-two" className="merlin-turn-select" value={bombaTeamTwoId}
                  disabled={pending || bombaRound?.status === "running"}
                  onChange={(event) => {
                    const id = event.target.value;
                    setBombaTeamTwoId(id);
                    const members = players.filter((player) => player.team_id === id);
                    setBombaDescriberTwoId(members[0]?.id ?? "");
                    setBombaGuesserTwoId(members[1]?.id ?? "");
                  }}>
                  <option value="">Wybierz drugą drużynę</option>
                  {teams.filter((team) => team.id !== bombaTeamOneId).map((team) =>
                    <option key={team.id} value={team.id}>{team.name}</option>
                  )}
                </select>
              </div>
            </div>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="bomba-describer-one">Opisujący — {teams.find((team) => team.id === bombaTeamOneId)?.name ?? "Drużyna 1"}</label>
                <select id="bomba-describer-one" className="merlin-turn-select" value={bombaDescriberOneId}
                  disabled={pending || bombaRound?.status === "running" || !bombaTeamOneId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setBombaDescriberOneId(id);
                    const members = players.filter((player) => player.team_id === bombaTeamOneId && player.id !== id);
                    setBombaGuesserOneId(members[0]?.id ?? "");
                  }}>
                  <option value="">Wybierz opisującego</option>
                  {players.filter((player) => player.team_id === bombaTeamOneId).map((player) =>
                    <option key={player.id} value={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="bomba-guesser-one">Zgadujący — {teams.find((team) => team.id === bombaTeamOneId)?.name ?? "Drużyna 1"}</label>
                <select id="bomba-guesser-one" className="merlin-turn-select" value={bombaGuesserOneId}
                  disabled={pending || bombaRound?.status === "running" || !bombaTeamOneId}
                  onChange={(event) => setBombaGuesserOneId(event.target.value)}>
                  <option value="">Wybierz zgadującego</option>
                  {players.filter((player) => player.team_id === bombaTeamOneId && player.id !== bombaDescriberOneId).map((player) =>
                    <option key={player.id} value={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
            </div>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="bomba-describer-two">Opisujący — {teams.find((team) => team.id === bombaTeamTwoId)?.name ?? "Drużyna 2"}</label>
                <select id="bomba-describer-two" className="merlin-turn-select" value={bombaDescriberTwoId}
                  disabled={pending || bombaRound?.status === "running" || !bombaTeamTwoId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setBombaDescriberTwoId(id);
                    const members = players.filter((player) => player.team_id === bombaTeamTwoId && player.id !== id);
                    setBombaGuesserTwoId(members[0]?.id ?? "");
                  }}>
                  <option value="">Wybierz opisującego</option>
                  {players.filter((player) => player.team_id === bombaTeamTwoId).map((player) =>
                    <option key={player.id} value={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="bomba-guesser-two">Zgadujący — {teams.find((team) => team.id === bombaTeamTwoId)?.name ?? "Drużyna 2"}</label>
                <select id="bomba-guesser-two" className="merlin-turn-select" value={bombaGuesserTwoId}
                  disabled={pending || bombaRound?.status === "running" || !bombaTeamTwoId}
                  onChange={(event) => setBombaGuesserTwoId(event.target.value)}>
                  <option value="">Wybierz zgadującego</option>
                  {players.filter((player) => player.team_id === bombaTeamTwoId && player.id !== bombaDescriberTwoId).map((player) =>
                    <option key={player.id} value={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
            </div>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="bomba-starting-team">Drużyna rozpoczynająca</label>
                <select id="bomba-starting-team" className="merlin-turn-select" value={bombaStartingTeamIndex}
                  disabled={pending || bombaRound?.status === "running"}
                  onChange={(event) => setBombaStartingTeamIndex(Number(event.target.value) as 0 | 1)}>
                  <option value={0}>{teams.find((team) => team.id === bombaTeamOneId)?.name ?? "Drużyna 1"}</option>
                  <option value={1}>{teams.find((team) => team.id === bombaTeamTwoId)?.name ?? "Drużyna 2"}</option>
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="bomba-first-prompt">Pierwsze hasło</label>
                <input id="bomba-first-prompt" className="merlin-turn-select" value={bombaFirstPrompt}
                  onChange={(event) => setBombaFirstPrompt(event.target.value)} maxLength={500}
                  disabled={pending || bombaRound?.status === "running"} placeholder="Dwa słowa, np. Łódź podwodna" />
              </div>
            </div>
            {bombaRound?.status === "running" ? (
              <>
                <div className="room-setting">
                  <span>Pozostały czas</span>
                  <strong className="room-timer-value">
                    {formatRemainingTime(getBombaRemainingMs({
                      teamIds: [bombaRound.team_one_id, bombaRound.team_two_id],
                      scoreAtStart: [bombaRound.score_one_at_start, bombaRound.score_two_at_start],
                      durationMs: bombaRound.duration_ms,
                      startedAt: Date.parse(bombaRound.started_at),
                      activeTeamIndex: bombaRound.active_team_index,
                      currentPrompt: bombaRound.current_prompt,
                      promptsUsed: bombaRound.prompts_used,
                      status: "running",
                      winnerTeamId: null,
                      completedAt: null
                    }, clockNow + clockOffsetMs))}
                  </strong>
                </div>
                <div className="room-setting">
                  <span>Bomba u</span>
                  <strong>{teams.find((team) => team.id === (bombaRound.active_team_index === 0 ? bombaRound.team_one_id : bombaRound.team_two_id))?.name ?? "Drużyny"}</strong>
                </div>
                <div className="room-setting">
                  <span>Hasło dla prowadzącego</span>
                  <strong>{bombaRound.current_prompt}</strong>
                </div>
                <div className="room-setting">
                  <span>Czas startowy</span>
                  <strong>{Math.ceil(bombaRound.duration_ms / 1000)} s · przewaga {Math.abs(bombaRound.score_one_at_start - bombaRound.score_two_at_start)} pkt</strong>
                </div>
                <div className="engine-run-controls">
                  <div className="room-config-select">
                    <label htmlFor="bomba-next-prompt">Kolejne hasło (wymagane po poprawnej odpowiedzi)</label>
                    <input id="bomba-next-prompt" className="merlin-turn-select" value={bombaNextPrompt}
                      onChange={(event) => setBombaNextPrompt(event.target.value)} maxLength={500}
                      disabled={pending} placeholder="Dwa słowa, np. Czarna kawa" />
                  </div>
                  <button className="button button-launch" type="button" disabled={pending || bombaNextPrompt.trim().split(/\s+/u).length !== 2}
                    onClick={() => void resolveBombaAnswer(true)}>Poprawna — przekaż bombę →</button>
                  <button className="button button-secondary" type="button" disabled={pending}
                    onClick={() => void resolveBombaAnswer(false)}>Błędna — bomba zostaje</button>
                </div>
              </>
            ) : bombaRound?.status === "completed" ? (
              <div className="room-setting">
                <span>Finał zakończony — wygrywa</span>
                <strong>{teams.find((team) => team.id === bombaRound.winner_team_id)?.name ?? "—"}</strong>
              </div>
            ) : null}
            <button className="button button-launch" type="button"
              disabled={pending || room?.status !== "in_progress" || !bombaTeamOneId || !bombaTeamTwoId || bombaTeamOneId === bombaTeamTwoId || !bombaDescriberOneId || !bombaGuesserOneId || !bombaDescriberTwoId || !bombaGuesserTwoId || bombaDescriberOneId === bombaGuesserOneId || bombaDescriberTwoId === bombaGuesserTwoId || bombaFirstPrompt.trim().split(/\s+/u).length !== 2 || bombaRound?.status === "running" || graNaPRound?.status === "running"}
              onClick={() => void prepareBombaRound()}>
              Uruchom finał Bomba <span>→</span>
            </button>
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">GRA NERDA / WARIANT B</p>
                <h2>Zegary szachowe drużyn</h2>
              </div>
              <span className="panel-counter">20 SEK. NA DRUŻYNĘ</span>
            </div>
            <p className="room-hint">Prowadzący zadaje pytanie otwarte z wieloma poprawnymi odpowiedziami. Drużyny odpowiadają na zmianę. Tylko poprawna, wcześniej niepodana odpowiedź przekazuje ruch; błędna lub powtórzona nie zatrzymuje zegara. Prowadzący ocenia poprawność odpowiedzi.</p>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="nerd-team-one">Drużyna 1</label>
                <select id="nerd-team-one" className="merlin-turn-select" value={nerdTeamOneId} disabled={pending || nerdRound?.status === "running"}
                  onChange={(event) => {
                    const id = event.target.value;
                    setNerdTeamOneId(id);
                    if (id === nerdTeamTwoId) setNerdTeamTwoId(teams.find((team) => team.id !== id)?.id ?? "");
                  }}>
                  <option value="">Wybierz drużynę</option>
                  {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="nerd-team-two">Drużyna 2</label>
                <select id="nerd-team-two" className="merlin-turn-select" value={nerdTeamTwoId} disabled={pending || nerdRound?.status === "running"}
                  onChange={(event) => setNerdTeamTwoId(event.target.value)}>
                  <option value="">Wybierz drugą drużynę</option>
                  {teams.filter((team) => team.id !== nerdTeamOneId).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </div>
            </div>
            <label className="score-reason-label" htmlFor="nerd-question">Pytanie otwarte</label>
            <textarea id="nerd-question" className="merlin-turn-select" rows={2} value={nerdQuestion} disabled={pending || nerdRound?.status === "running"}
              onChange={(event) => setNerdQuestion(event.target.value)} placeholder="Np. Wymień planety Układu Słonecznego." />
            {nerdRound?.status === "running" ? (
              <div className="usta-live-controls">
                <div className="room-setting">
                  <span>{teams.find((team) => team.id === nerdRound.team_one_id)?.name ?? "Drużyna 1"}</span>
                  <strong>{formatRemainingTime(nerdRound.clock.activeTeamIndex === 0
                    ? getNerdClockRemainingMs(nerdRound.clock, clockNow + clockOffsetMs)
                    : nerdRound.clock.remainingMs[0])}</strong>
                </div>
                <div className="room-setting">
                  <span>{teams.find((team) => team.id === nerdRound.team_two_id)?.name ?? "Drużyna 2"}</span>
                  <strong>{formatRemainingTime(nerdRound.clock.activeTeamIndex === 1
                    ? getNerdClockRemainingMs(nerdRound.clock, clockNow + clockOffsetMs)
                    : nerdRound.clock.remainingMs[1])}</strong>
                </div>
                <div className="room-setting">
                  <span>Teraz odpowiada</span>
                  <strong>{teams.find((team) => team.id === nerdRound.clock.teamIds[nerdRound.clock.activeTeamIndex])?.name ?? "Drużyna"}</strong>
                </div>
                <div className="room-setting">
                  <span>Poprawne, unikalne odpowiedzi</span>
                  <strong>{nerdRound.clock.acceptedAnswers.length}</strong>
                </div>
                <label className="score-reason-label" htmlFor="nerd-answer">Odpowiedź drużyny</label>
                <input id="nerd-answer" className="score-reason-input" value={nerdAnswerInput}
                  onChange={(event) => setNerdAnswerInput(event.target.value)} disabled={pending}
                  placeholder="Wpisz odpowiedź podaną przez drużynę" />
                <div className="engine-run-controls">
                  <button className="button button-secondary" type="button" disabled={pending || !nerdAnswerInput.trim()}
                    onClick={() => void resolveNerdAnswer(true)}>Poprawna — przekaż ruch</button>
                  <button className="button button-secondary" type="button" disabled={pending || !nerdAnswerInput.trim()}
                    onClick={() => void resolveNerdAnswer(false)}>Błędna — zegar biegnie dalej</button>
                </div>
              </div>
            ) : nerdRound?.status === "completed" ? (
              <div className="room-setting">
                <span>Zwycięzca</span>
                <strong>{teams.find((team) => team.id === nerdRound.winner_team_id)?.name ?? "—"}</strong>
              </div>
            ) : null}
            <button className="button button-launch" type="button"
              disabled={pending || room?.status !== "in_progress" || !nerdTeamOneId || !nerdTeamTwoId || nerdTeamOneId === nerdTeamTwoId || !nerdQuestion.trim() || nerdRound?.status === "running"}
              onClick={() => void prepareNerdRound()}>
              Uruchom Gra Nerda <span>→</span>
            </button>
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">REWOLWER / PRZYGOTOWANIE RUNDY</p>
                <h2>Jedno hasło, dwie drużyny</h2>
              </div>
              <span className="panel-counter">BEZ LIMITU CZASU</span>
            </div>
            <p className="room-hint">Wybierz dwie drużyny i po jednym podpowiadającym. Obaj podpowiadający otrzymają to samo hasło na prywatny ekran. Drużyny próbują na zmianę; po błędnej odpowiedzi kolej przechodzi na drugą stronę. Skojarzenia są wypowiadane na żywo, a prowadzący pilnuje zakazu podania hasła i form pochodnych — aplikacja nie ocenia automatycznie polskiej morfologii.</p>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="revolver-team-one">Drużyna 1</label>
                <select id="revolver-team-one" className="merlin-turn-select" value={revolverTeamOneId} disabled={pending || revolverRound?.status === "running"}
                  onChange={(event) => {
                    const id = event.target.value;
                    setRevolverTeamOneId(id);
                    setRevolverClueGiverOneId(players.find((player) => player.team_id === id)?.id ?? "");
                    if (id === revolverTeamTwoId) {
                      const other = teams.find((team) => team.id !== id && players.some((player) => player.team_id === team.id))?.id ?? "";
                      setRevolverTeamTwoId(other);
                      setRevolverClueGiverTwoId(players.find((player) => player.team_id === other)?.id ?? "");
                    }
                  }}>
                  <option value="">Wybierz drużynę</option>
                  {teams.filter((team) => players.some((player) => player.team_id === team.id)).map((team) =>
                    <option key={team.id} value={team.id}>{team.name}</option>
                  )}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="revolver-team-two">Drużyna 2</label>
                <select id="revolver-team-two" className="merlin-turn-select" value={revolverTeamTwoId} disabled={pending || revolverRound?.status === "running"}
                  onChange={(event) => {
                    const id = event.target.value;
                    setRevolverTeamTwoId(id);
                    setRevolverClueGiverTwoId(players.find((player) => player.team_id === id)?.id ?? "");
                  }}>
                  <option value="">Wybierz drugą drużynę</option>
                  {teams.filter((team) => team.id !== revolverTeamOneId && players.some((player) => player.team_id === team.id)).map((team) =>
                    <option key={team.id} value={team.id}>{team.name}</option>
                  )}
                </select>
              </div>
            </div>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="revolver-clue-one">Podpowiadający — {teams.find((team) => team.id === revolverTeamOneId)?.name ?? "Drużyna 1"}</label>
                <select id="revolver-clue-one" className="merlin-turn-select" value={revolverClueGiverOneId} disabled={pending || revolverRound?.status === "running" || !revolverTeamOneId}
                  onChange={(event) => setRevolverClueGiverOneId(event.target.value)}>
                  <option value="">Wybierz osobę</option>
                  {players.filter((player) => player.team_id === revolverTeamOneId).map((player) =>
                    <option key={player.id} value={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="revolver-clue-two">Podpowiadający — {teams.find((team) => team.id === revolverTeamTwoId)?.name ?? "Drużyna 2"}</label>
                <select id="revolver-clue-two" className="merlin-turn-select" value={revolverClueGiverTwoId} disabled={pending || revolverRound?.status === "running" || !revolverTeamTwoId}
                  onChange={(event) => setRevolverClueGiverTwoId(event.target.value)}>
                  <option value="">Wybierz osobę</option>
                  {players.filter((player) => player.team_id === revolverTeamTwoId).map((player) =>
                    <option key={player.id} value={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
            </div>
            <label className="score-reason-label" htmlFor="revolver-secret">Tajne hasło (jedno słowo)</label>
            <input id="revolver-secret" className="score-reason-input" value={revolverSecretWord}
              onChange={(event) => setRevolverSecretWord(event.target.value)} disabled={pending || revolverRound?.status === "running"}
              placeholder="Hasło widoczne tylko dla prowadzącego i podpowiadających" />
            {revolverRound?.status === "running" ? (
              <div className="usta-live-controls">
                <div className="room-setting">
                  <span>Teraz próbuje</span>
                  <strong>{teams.find((team) => team.id === (revolverRound.active_team_index === 0 ? revolverRound.team_one_id : revolverRound.team_two_id))?.name ?? "Drużyna"}</strong>
                </div>
                <div className="room-setting">
                  <span>Podpowiadający</span>
                  <strong>{players.find((player) => player.id === (revolverRound.active_team_index === 0 ? revolverRound.clue_giver_one_id : revolverRound.clue_giver_two_id))?.nickname ?? "—"}</strong>
                </div>
                <div className="room-setting">
                  <span>Liczba prób</span>
                  <strong>{revolverRound.attempt_count}</strong>
                </div>
                <label className="score-reason-label" htmlFor="revolver-guess">Odpowiedź drużyny</label>
                <input id="revolver-guess" className="score-reason-input" value={revolverGuessInput}
                  onChange={(event) => setRevolverGuessInput(event.target.value)} disabled={pending}
                  onKeyDown={(event) => { if (event.key === "Enter") void submitRevolverAttempt(); }}
                  placeholder="Jedno słowo — odpowiedź drużyny" />
                <button className="button button-secondary" type="button" disabled={pending || !revolverGuessInput.trim()}
                  onClick={() => void submitRevolverAttempt()}>Rozlicz próbę</button>
              </div>
            ) : revolverRound?.status === "completed" ? (
              <div className="room-setting">
                <span>Zwycięzca rundy</span>
                <strong>{teams.find((team) => team.id === revolverRound.winner_team_id)?.name ?? "—"} · {revolverRound.attempt_count} prób</strong>
              </div>
            ) : null}
            <button className="button button-launch" type="button"
              disabled={pending || room?.status !== "in_progress" || !revolverTeamOneId || !revolverTeamTwoId || revolverTeamOneId === revolverTeamTwoId || !revolverClueGiverOneId || !revolverClueGiverTwoId || revolverClueGiverOneId === revolverClueGiverTwoId || !revolverSecretWord.trim() || revolverRound?.status === "running"}
              onClick={() => void prepareRevolverRound()}>
              Przygotuj Rewolwer <span>→</span>
            </button>
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">USTA USTA / PRZYGOTOWANIE RUNDY</p>
                <h2>Odczytywanie z ruchu ust</h2>
              </div>
              <span className="panel-counter">60 SEK. · +1 / SŁOWO</span>
            </div>
            <p className="room-hint">Wybierz drużynę i dwie osoby. Jedna zakłada słuchawki, druga dostaje zdanie na prywatny ekran. Hasło nie jest wysyłane do zgadującego ani na Studio TV.</p>
            <label className="score-reason-label" htmlFor="usta-team">Drużyna</label>
            <select id="usta-team" className="merlin-turn-select" value={ustaTeamId} disabled={pending}
              onChange={(event) => {
                const teamId = event.target.value;
                setUstaTeamId(teamId);
                const members = players.filter((player) => player.team_id === teamId);
                setUstaGuesserId(members[0]?.id ?? "");
                setUstaMoutherId(members[1]?.id ?? "");
              }}>
              <option value="">Wybierz drużynę</option>
              {teams.filter((team) => players.filter((player) => player.team_id === team.id).length >= 2).map((team) =>
                <option value={team.id} key={team.id}>{team.name}</option>
              )}
            </select>
            <div className="engine-run-controls">
              <div className="room-config-select">
                <label htmlFor="usta-guesser">Słuchawki / zgaduje</label>
                <select id="usta-guesser" className="merlin-turn-select" value={ustaGuesserId} disabled={pending || !ustaTeamId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setUstaGuesserId(id);
                    if (id === ustaMoutherId) setUstaMoutherId(players.find((p) => p.team_id === ustaTeamId && p.id !== id)?.id ?? "");
                  }}>
                  <option value="">Wybierz osobę</option>
                  {players.filter((player) => player.team_id === ustaTeamId).map((player) =>
                    <option value={player.id} key={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
              <div className="room-config-select">
                <label htmlFor="usta-mouther">Pokazuje ruchem ust</label>
                <select id="usta-mouther" className="merlin-turn-select" value={ustaMoutherId} disabled={pending || !ustaTeamId}
                  onChange={(event) => setUstaMoutherId(event.target.value)}>
                  <option value="">Wybierz osobę</option>
                  {players.filter((player) => player.team_id === ustaTeamId && player.id !== ustaGuesserId).map((player) =>
                    <option value={player.id} key={player.id}>{player.nickname}</option>
                  )}
                </select>
              </div>
            </div>
            <button className="button button-secondary" type="button" disabled={pending || !ustaTeamId}
              onClick={() => randomizeUstaPair(ustaTeamId)}>Losuj parę</button>
            <label className="score-reason-label" htmlFor="usta-prompt">Zdanie / hasło</label>
            <textarea id="usta-prompt" className="merlin-turn-select" rows={3} value={ustaPrompt} disabled={pending}
              onChange={(event) => setUstaPrompt(event.target.value)} placeholder="Wpisz zdanie, które będzie odczytywane z ruchu ust." />
            {ustaTimedRound?.status === "running" ? (
              <div className="usta-live-controls">
                <div className="engine-timer">
                  <small>POZOSTAŁY CZAS · 60 SEKUND</small>
                  <strong>{formatRemainingTime(getUstaUstaRemainingMs(ustaTimedRound, clockNow + clockOffsetMs))}</strong>
                </div>
                <div className="room-setting">
                  <span>Punkty za słowa</span>
                  <strong>{ustaTimedRound.round.guessedWordIndexes.length} / {ustaTimedRound.round.words.length}</strong>
                </div>
                <label className="score-reason-label" htmlFor="usta-guess">Odgadnięte słowo</label>
                <input id="usta-guess" className="score-reason-input" value={ustaGuessInput}
                  onChange={(event) => setUstaGuessInput(event.target.value)} disabled={pending}
                  onKeyDown={(event) => { if (event.key === "Enter") void submitUstaUstaGuess(); }}
                  placeholder="Wpisz słowo podane przez zgadującego" />
                <div className="engine-run-controls">
                  <button className="button button-secondary" type="button" disabled={pending || !ustaGuessInput.trim()}
                    onClick={() => void submitUstaUstaGuess()}>Zalicz słowo (+1)</button>
                  <button className="button button-secondary" type="button" disabled={pending}
                    onClick={() => void finishUstaUstaRound()}>Zakończ rundę</button>
                </div>
              </div>
            ) : ustaTimedRound?.status === "completed" ? (
              <div className="room-setting">
                <span>Ostatnia runda</span>
                <strong>{ustaTimedRound.round.guessedWordIndexes.length} / {ustaTimedRound.round.words.length} pkt</strong>
              </div>
            ) : null}
            <button className="button button-launch" type="button"
              disabled={pending || room?.status !== "in_progress" || !ustaTeamId || !ustaGuesserId || !ustaMoutherId || ustaGuesserId === ustaMoutherId || !ustaPrompt.trim() || ustaTimedRound?.status === "running"}
              onClick={() => void prepareUstaUstaRound()}>
              Przydziel role i wyślij hasło <span>→</span>
            </button>
          </div>

          <div className="panel merlin-deck-panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">MERLIN, MONRO / RUNDA NA ŻYWO</p>
                <h2>{activeMerlinTurn ? "Aktywna tura" : "Przygotuj następną turę"}</h2>
              </div>
              <span className="panel-counter">AI / NO REPEAT</span>
            </div>
            <p className="room-hint">
              Po każdym rozliczeniu karta zmienia się automatycznie. AI generuje kolejną kartę w trakcie biegnącej minuty. Odpowiedź i trzy tabu widzi tylko opisujący.
            </p>
            {activeMerlinTurn ? (
              <>
                <div className="room-setting">
                  <span>Drużyna</span>
                  <strong>{teams.find((team) => team.id === activeMerlinTurn.team_id)?.name ?? "Drużyna"}</strong>
                </div>
                <div className="room-setting">
                  <span>Opisuje</span>
                  <strong>{players.find((player) => player.id === activeMerlinTurn.describer_player_id)?.nickname ?? activeMerlinTurn.describer_nickname}</strong>
                </div>
                <div className="room-setting">
                  <span>Zgaduję</span>
                  <strong>{players.find((player) => player.id === activeMerlinTurn.guesser_player_id)?.nickname ?? activeMerlinTurn.guesser_nickname}</strong>
                </div>
                <div className="engine-timer">
                  <small>POZOSTAŁY CZAS · SERWEROWY</small>
                  <strong>{formatRemainingTime(getPersistedRemainingMs(activeMerlinTurn, clockNow + clockOffsetMs))}</strong>
                </div>
                {activeMerlinTurn.status === "ready" && !activeMerlinTurn.current_card_id && (
                  <button
                    className="button button-launch"
                    type="button"
                    disabled={pending}
                    onClick={() => void drawMerlinCard()}
                  >
                    Wygeneruj pierwszą kartę AI <span>→</span>
                  </button>
                )}
                {activeMerlinTurn.status === "ready" && activeMerlinTurn.current_card_id && (
                  <div className="merlin-adjudication">
                    <strong>Pierwsza karta jest już na prywatnym ekranie opisującego.</strong>
                    <p>Minutnik jeszcze nie biegnie. Uruchom go, gdy opisujący i zgadujący będą gotowi.</p>
                  </div>
                )}
                <div className="engine-run-controls">
                  {activeMerlinTurn.status === "ready" && (
                    <button
                      className="button button-launch"
                      type="button"
                      disabled={pending || !activeMerlinTurn.current_card_id}
                      onClick={() => void performMerlinTurnAction("start")}
                    >
                      Start · 60 sekund <span>→</span>
                    </button>
                  )}
                  {activeMerlinTurn.status === "running" && (
                    <button className="button button-secondary" type="button" disabled={pending} onClick={() => void performMerlinTurnAction("pause")}>
                      Pauza
                    </button>
                  )}
                  {activeMerlinTurn.status === "paused" && (
                    <button className="button button-launch" type="button" disabled={pending} onClick={() => void performMerlinTurnAction("resume")}>
                      Wznów <span>→</span>
                    </button>
                  )}
                  <button className="button button-primary" type="button" disabled={pending} onClick={() => void performMerlinTurnAction("complete")}>
                    Zakończ turę
                  </button>
                </div>
                {activeMerlinTurn.status === "running" && (
                  activeMerlinTurn.current_card_id ? (
                    <div className="merlin-adjudication">
                      <strong>Karta jest aktywna na ekranie opisującego.</strong>
                      <p>Potwierdź wynik. Jedno lub kilka zakazanych słów na tej karcie oznacza łącznie −1 pkt; po faulu karta jest zmieniana.</p>
                      <div className="engine-run-controls">
                        <button className="button button-launch" type="button" disabled={pending} onClick={() => void adjudicateMerlinCard("correct")}>Odgadnięta · +1</button>
                        <button className="button button-secondary" type="button" disabled={pending} onClick={() => void adjudicateMerlinCard("foul")}>Tabu (1–3 słowa) · −1</button>
                        <button className="button button-secondary" type="button" disabled={pending} onClick={() => void adjudicateMerlinCard("skip")}>Pas · −1</button>
                      </div>
                    </div>
                  ) : (
                    <button
                      className="button button-launch"
                      type="button"
                      disabled={pending || getPersistedRemainingMs(activeMerlinTurn, clockNow + clockOffsetMs) === 0}
                      onClick={() => void drawMerlinCard()}
                    >
                      Generuj kolejną kartę AI <span>→</span>
                    </button>
                  )
                )}
                {activeMerlinTurn.current_card_id === null && activeMerlinTurn.status !== "ready" && (
                  <p className="room-hint">Po rozliczeniu AI automatycznie przygotuje następną kartę. Minutnik nie zatrzymuje się na czas generowania.</p>
                )}
                <p className="room-hint">Rewizja tury: {activeMerlinTurn.revision}. Każde rozliczenie jest jednorazowe i zapisane w dzienniku.</p>
              </>
            ) : (
              <>
                <p className="room-hint">Wybierz dwie osoby z tej samej drużyny. Domyślna długość tury to 60 sekund.</p>
                <label className="score-reason-label" htmlFor="merlin-team">Drużyna</label>
                <select
                  id="merlin-team"
                  className="merlin-turn-select"
                  value={merlinTeamId}
                  disabled={pending}
                  onChange={(event) => {
                    const teamId = event.target.value;
                    const members = players.filter((player) => player.team_id === teamId);
                    setMerlinTeamId(teamId);
                    setMerlinDescriberId(members[0]?.id ?? "");
                    setMerlinGuesserId(members[1]?.id ?? "");
                  }}
                >
                  <option value="">Wybierz drużynę</option>
                  {teams.filter((team) => players.filter((player) => player.team_id === team.id).length >= 2).map((team) => (
                    <option value={team.id} key={team.id}>{team.name}</option>
                  ))}
                </select>
                <label className="score-reason-label" htmlFor="merlin-describer">Kto opisuje?</label>
                <select
                  id="merlin-describer"
                  className="merlin-turn-select"
                  value={merlinDescriberId}
                  disabled={pending || !merlinTeamId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setMerlinDescriberId(id);
                    if (id === merlinGuesserId) {
                      setMerlinGuesserId(players.find((player) => player.team_id === merlinTeamId && player.id !== id)?.id ?? "");
                    }
                  }}
                >
                  <option value="">Wybierz opisującego</option>
                  {players.filter((player) => player.team_id === merlinTeamId).map((player) => (
                    <option value={player.id} key={player.id}>{player.nickname}</option>
                  ))}
                </select>
                <label className="score-reason-label" htmlFor="merlin-guesser">Kto zgaduje?</label>
                <select
                  id="merlin-guesser"
                  className="merlin-turn-select"
                  value={merlinGuesserId}
                  disabled={pending || !merlinTeamId}
                  onChange={(event) => setMerlinGuesserId(event.target.value)}
                >
                  <option value="">Wybierz zgadującego</option>
                  {players.filter((player) => player.team_id === merlinTeamId && player.id !== merlinDescriberId).map((player) => (
                    <option value={player.id} key={player.id}>{player.nickname}</option>
                  ))}
                </select>
                <div className="merlin-deck-status">
                  <strong>60 sekund</strong>
                  <span>na jak największą liczbę kart</span>
                </div>
                <button
                  className="button button-launch"
                  type="button"
                  disabled={pending || room?.status !== "in_progress" || !merlinTeamId || !merlinDescriberId || !merlinGuesserId || merlinDescriberId === merlinGuesserId}
                  onClick={() => void prepareMerlinTurn()}
                >
                  Przygotuj turę <span>→</span>
                </button>
              </>
            )}
            {merlinGeneratedCount > 0 && (
              <div className="merlin-deck-status">
                <strong>{merlinGeneratedCount} unikalnych kart AI</strong>
                <span>od początku tej sesji</span>
              </div>
            )}
            <p className="room-hint">Punktacja: poprawna odpowiedź +1, tabu na karcie (niezależnie od liczby wypowiedzianych zakazanych słów) −1 i zmiana karty, pas −1.</p>
          </div>

          <div className="panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">HISTORIA / OŚ CZASU</p>
                <h2>Dziennik wieczoru</h2>
              </div>
              <span className="panel-counter">OSTATNIE {roomEvents.length}</span>
            </div>
            {roomEvents.length === 0 ? (
              <p className="room-hint">Zdarzenia pojawią się tutaj, gdy gracze zaczną dołączać i zmieniać ustawienia.</p>
            ) : (
              <div className="room-event-timeline">
                {roomEvents.map((event) => (
                  <div className="room-event-item" key={event.id}>
                    <span className="room-event-dot" />
                    <div className="room-event-content">
                      <strong>{EVENT_LABELS[event.event_type] ?? "Zdarzenie"}</strong>
                      <p>{describeRoomEvent(event)}</p>
                      <small>{new Date(event.created_at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="room-panel-heading">
              <div>
                <p className="eyebrow">STEROWANIE SESJĄ</p>
                <h2>Przebieg show</h2>
              </div>
            </div>
            <div className="room-controls">
              {room?.status === "lobby" && (
                <button
                  className="button button-launch"
                  type="button"
                  disabled={pending || !canStart}
                  onClick={() => void changeStatus("in_progress")}
                >Rozpocznij show <span>→</span></button>
              )}
              {room?.status === "in_progress" && (
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={pending}
                  onClick={() => void changeStatus("paused")}
                >Wstrzymaj</button>
              )}
              {room?.status === "paused" && (
                <button
                  className="button button-launch"
                  type="button"
                  disabled={pending}
                  onClick={() => void changeStatus("in_progress")}
                >Wznów show <span>→</span></button>
              )}
              {(room?.status === "in_progress" || room?.status === "paused") && (
                <button
                  className="button button-danger"
                  type="button"
                  disabled={pending}
                  onClick={() => void changeStatus("finished")}
                >Zakończ sesję</button>
              )}
            </div>
            {room?.status === "lobby" && (
              <p className="room-hint">
                {players.length < 2
                  ? "Potrzebujesz co najmniej dwóch graczy."
                  : unassignedCount > 0
                    ? `Przypisz do drużyn jeszcze ${unassignedCount} osób.`
                    : "Wszyscy przypisani. Możesz rozpocząć show."}
              </p>
            )}
            {room?.status === "finished" && <p className="room-hint">Ta sesja jest zakończona i nie można jej wznowić.</p>}
          </div>
        </section>

        <aside className="room-side-column">
          <div className="panel">
            <p className="eyebrow">USTAWIENIA WIECZORU</p>
            <h2>Format sesji</h2>
            {room ? (
              <>
                <div className="room-config-row">
                  <div><strong>Limit uczestników</strong><small>2–32 osoby, nie mniej niż aktualna liczba graczy.</small></div>
                  <div className="stepper">
                    <button
                      type="button"
                      aria-label="Zmniejsz limit uczestników"
                      disabled={pending || room.status !== "lobby" || room.max_players <= Math.max(2, players.length)}
                      onClick={() => void changeConfiguration({ maxPlayers: room.max_players - 1 })}
                    >−</button>
                    <output>{room.max_players}</output>
                    <button
                      type="button"
                      aria-label="Zwiększ limit uczestników"
                      disabled={pending || room.status !== "lobby" || room.max_players >= 32}
                      onClick={() => void changeConfiguration({ maxPlayers: room.max_players + 1 })}
                    >+</button>
                  </div>
                </div>

                <div className="room-config-row">
                  <div><strong>Liczba drużyn</strong><small>Zmiana liczby drużyn czyści dotychczasowe przydziały.</small></div>
                  <div className="stepper">
                    <button
                      type="button"
                      aria-label="Zmniejsz liczbę drużyn"
                      disabled={pending || room.status !== "lobby" || room.team_count <= 2}
                      onClick={() => void changeConfiguration({ teamCount: room.team_count - 1 })}
                    >−</button>
                    <output>{room.team_count}</output>
                    <button
                      type="button"
                      aria-label="Zwiększ liczbę drużyn"
                      disabled={pending || room.status !== "lobby" || room.team_count >= 4}
                      onClick={() => void changeConfiguration({ teamCount: room.team_count + 1 })}
                    >+</button>
                  </div>
                </div>

                <div className="room-config-select">
                  <label htmlFor="room-host-mode">Prowadzący</label>
                  <select
                    id="room-host-mode"
                    value={room.host_mode}
                    disabled={pending || room.status !== "lobby"}
                    onChange={(event) => void changeConfiguration({ hostMode: event.target.value as HostMode })}
                  >
                    <option value="human">Człowiek</option>
                    <option value="pan-presja">Pan Presja</option>
                  </select>
                </div>

                {room.host_mode === "pan-presja" && (
                  <div className="room-config-select">
                    <label htmlFor="room-host-persona">Osobowość Pana Presji</label>
                    <select
                      id="room-host-persona"
                      value={room.host_persona}
                      disabled={pending || room.status !== "lobby"}
                      onChange={(event) => void changeConfiguration({ hostPersona: event.target.value as HostPersona })}
                    >
                      <option value="showman">Showman</option>
                      <option value="sarkasta">Sarkasta</option>
                      <option value="gentleman">Gentleman</option>
                      <option value="bez-litosci">Bez litości</option>
                    </select>
                  </div>
                )}
                {room.status !== "lobby" && <p className="room-hint">Konfiguracja jest zablokowana po rozpoczęciu show.</p>}
              </>
            ) : (
              <p className="room-hint">Ładowanie ustawień...</p>
            )}
          </div>

          <div className="connection-card">
            <div className="connection-icon">⌁</div>
            <div>
              <strong>Synchronizacja na żywo</strong>
              <p>Lista graczy, przydziały i status sesji są pobierane z Supabase Realtime. Prywatne dane graczy nie trafiają do publicznego rosteru.</p>
            </div>
          </div>
        </aside>
      </div>

      <p className="status-message room-status-message" role="status">{notice}</p>
    </main>
  );
}
