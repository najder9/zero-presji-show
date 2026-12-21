"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { RoomPlayer, RoomPublicState } from "@/lib/domain/room";
import type { Team } from "@/lib/domain/lobby";
import {
  getPrivatePlayerState,
  getRoomPublicState,
  getRoomRoster,
  getActiveCompetitionRun,
  getActiveMerlinTurn,
  getServerClockOffsetMs,
  getRoomScores,
  leaveRoom,
  subscribeToPrivatePlayerState,
  subscribeToRoom,
  type PersistedCompetitionRun,
  type PersistedMerlinTurn,
  type PrivatePlayerState,
  type TeamScore
} from "@/lib/supabase/room-api";
import { ensureAnonymousSession } from "@/lib/supabase/auth";
import { formatRemainingTime, getPersistedRemainingMs } from "@/lib/game-engine/persisted-clock";

export default function PlayerRoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = params.roomId;

  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [scores, setScores] = useState<TeamScore[]>([]);
  const [activeRun, setActiveRun] = useState<PersistedCompetitionRun | null>(null);
  const [activeMerlinTurn, setActiveMerlinTurn] = useState<PersistedMerlinTurn | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [privateState, setPrivateState] = useState<PrivatePlayerState | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [leaving, setLeaving] = useState(false);

  const refresh = useCallback(async (currentPlayerId: string) => {
    const [nextRoom, roster, nextPrivateState, nextScores, nextRun, nextMerlinTurn, serverClockOffset] = await Promise.all([
      getRoomPublicState(roomId),
      getRoomRoster(roomId),
      getPrivatePlayerState(currentPlayerId),
      getRoomScores(roomId),
      getActiveCompetitionRun(roomId),
      getActiveMerlinTurn(roomId),
      getServerClockOffsetMs().catch(() => 0)
    ]);
    if (!roster.players.some((player) => player.id === currentPlayerId)) {
      setPrivateState(null);
      setPlayerId(null);
      setPlayers([]);
      sessionStorage.removeItem(`zp-player-id:${roomId}`);
      sessionStorage.removeItem(`zp-player-name:${roomId}`);
      throw new Error("Nie należysz już do tego pokoju. Prowadzący mógł usunąć Cię z lobby.");
    }
    setRoom(nextRoom);
    setPlayers(roster.players);
    setTeams(roster.teams);
    setPrivateState(nextPrivateState);
    setScores(nextScores);
    setActiveRun(nextRun);
    setActiveMerlinTurn(nextMerlinTurn);
    setClockOffsetMs(serverClockOffset);
  }, [roomId]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setClockNow(Date.now()), 250);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribeRoom: (() => void) | undefined;
    let unsubscribePrivate: (() => void) | undefined;

    async function connect() {
      try {
        const storedPlayerId = sessionStorage.getItem(`zp-player-id:${roomId}`);
        const storedPlayerName = sessionStorage.getItem(`zp-player-name:${roomId}`);

        if (!storedPlayerId) {
          throw new Error("Nie znaleziono lokalnej sesji gracza. Dołącz ponownie przez PIN.");
        }

        await ensureAnonymousSession();
        if (!active) return;

        setPlayerId(storedPlayerId);
        setPlayerName(storedPlayerName ?? "");

        await refresh(storedPlayerId);
        if (!active) return;

        setLoading(false);
        unsubscribeRoom = subscribeToRoom(roomId, () => {
          void refresh(storedPlayerId).catch((cause: unknown) => {
            if (active) setError(cause instanceof Error ? cause.message : "Utracono połączenie z pokojem.");
          });
        });
        unsubscribePrivate = subscribeToPrivatePlayerState(storedPlayerId, () => {
          void refresh(storedPlayerId).catch((cause: unknown) => {
            if (active) setError(cause instanceof Error ? cause.message : "Nie udało się odświeżyć prywatnego zadania.");
          });
        });
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Nie udało się połączyć z pokojem.");
          setLoading(false);
        }
      }
    }

    void connect();

    return () => {
      active = false;
      unsubscribeRoom?.();
      unsubscribePrivate?.();
    };
  }, [refresh, roomId]);

  async function handleLeaveRoom() {
    if (!window.confirm("Opuścić ten pokój?")) return;

    setLeaving(true);
    try {
      await leaveRoom(roomId);
      sessionStorage.removeItem(`zp-player-id:${roomId}`);
      sessionStorage.removeItem(`zp-player-name:${roomId}`);
      router.push("/join");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nie udało się opuścić pokoju.");
      setLeaving(false);
    }
  }

  const currentPlayer = players.find((player) => player.id === playerId);
  const currentTeam = teams.find((team) => team.id === currentPlayer?.team_id);
  const privateEntries = privateState ? Object.entries(privateState.private_payload) : [];
  const merlinPayload = privateState?.private_kind === "merlin-monro-card"
    ? privateState.private_payload
    : null;
  const merlinCharacter = typeof merlinPayload?.character === "string"
    ? merlinPayload.character
    : null;
  const merlinForbiddenWords = Array.isArray(merlinPayload?.forbidden_words)
    ? merlinPayload.forbidden_words.filter((word): word is string => typeof word === "string")
    : [];
  const merlinCategory = merlinPayload?.category === "real_person"
    ? "POSTAĆ PRAWDZIWA"
    : "POSTAĆ FIKCYJNA";

  return (
    <main className="player-room-page">
      <header className="room-topbar">
        <a className="brand" href="/">
          <span className="brand-mark">ZP</span>
          <span className="brand-copy">
            <strong>ZERO PRESJI</strong>
            <small>PLAYER SCREEN</small>
          </span>
        </a>
        <span className="live-indicator"><i /> {room?.status === "in_progress" ? "SHOW LIVE" : "POŁĄCZONO"}</span>
      </header>

      <section className="player-room-content">
        <p className="eyebrow">TWÓJ EKRAN / GRACZ</p>
        <h1>Cześć{playerName ? `, ${playerName}` : ""}.</h1>
        <p className="player-room-intro">To jest Twój prywatny ekran. Nie pokazujemy tu nikomu innemu Twoich ról ani zadań.</p>

        {loading && <div className="room-empty">Łączenie z pokojem...</div>}

        {error && (
          <div className="player-error" role="alert">
            <strong>Problem z połączeniem</strong>
            <p>{error}</p>
            <a href="/join">Dołącz ponownie</a>
          </div>
        )}

        {!loading && room && currentPlayer && (
          <>
            <div className="player-identity-card">
              <small>TWOJA DRUŻYNA</small>
              <strong>{currentTeam?.name ?? "Jeszcze nieprzypisana"}</strong>
              <span>{room.status === "lobby" ? "Czekaj na rozpoczęcie show." : room.status === "paused" ? "Prowadzący wstrzymał grę." : room.status === "finished" ? "Dzięki za udział!" : "Show trwa. Patrz na ekran TV."}</span>
            </div>

            {activeRun && (
              <section className="player-turn-card">
                <p className="eyebrow">AKTYWNA KONKURENCJA</p>
                <h2>{activeRun.phase_label}</h2>
                <div className="player-run-meta">
                  <span>RUNDA {activeRun.round_number}</span>
                  <span>STAN: {activeRun.status.toUpperCase()}</span>
                </div>
                <div className="player-run-timer">
                  <small>POZOSTAŁY CZAS</small>
                  <strong>{formatRemainingTime(getPersistedRemainingMs(activeRun, clockNow + clockOffsetMs))}</strong>
                </div>
                {activeRun.active_turn_index !== null && (
                  <strong className="player-turn-callout">
                    {activeRun.turn_order[activeRun.active_turn_index] === playerId
                      ? "TERAZ TWOJA KOLEJ"
                      : `TERAZ GRA: ${players.find((player) => player.id === activeRun.turn_order[activeRun.active_turn_index!])?.nickname ?? "INNY GRACZ"}`}
                  </strong>
                )}
              </section>
            )}

            {activeMerlinTurn && (
              <section className="player-turn-card merlin-live-turn-card">
                <p className="eyebrow">MERLIN, MONRO / TURA NA ŻYWO</p>
                <h2>{teams.find((team) => team.id === activeMerlinTurn.team_id)?.name ?? "Drużyna"}</h2>
                <div className="player-run-meta">
                  <span>{activeMerlinTurn.status === "running" ? "GRA W TRAKCIE" : activeMerlinTurn.status === "paused" ? "PAUZA" : "GOTOWI?"}</span>
                  <span>REV. {activeMerlinTurn.revision}</span>
                </div>
                <div className="player-run-timer">
                  <small>POZOSTAŁY CZAS</small>
                  <strong>{formatRemainingTime(getPersistedRemainingMs(activeMerlinTurn, clockNow + clockOffsetMs))}</strong>
                </div>
                <div className="room-setting">
                  <span>Opisuje</span>
                  <strong>{players.find((player) => player.id === activeMerlinTurn.describer_player_id)?.nickname ?? activeMerlinTurn.describer_nickname}</strong>
                </div>
                <div className="room-setting">
                  <span>Zgaduję</span>
                  <strong>{players.find((player) => player.id === activeMerlinTurn.guesser_player_id)?.nickname ?? activeMerlinTurn.guesser_nickname}</strong>
                </div>
                {playerId === activeMerlinTurn.describer_player_id && (
                  <strong className="player-turn-callout">TO TY OPISUJESZ — TWOJA KARTA JEST PONIŻEJ</strong>
                )}
                {playerId === activeMerlinTurn.guesser_player_id && (
                  <strong className="player-turn-callout">TO TY ZGADUJESZ — SŁUCHAJ OPISU</strong>
                )}
              </section>
            )}

            <section className="player-scoreboard-card">
              <p className="eyebrow">WYNIK WIECZORU</p>
              <div className="player-score-list">
                {teams.map((team, index) => (
                  <div className="player-score-line" key={team.id}>
                    <span className={`team-dot team-dot-${index + 1}`} />
                    <strong>{team.name}</strong>
                    <output>{scores.find((score) => score.team_id === team.id)?.score ?? 0}</output>
                  </div>
                ))}
              </div>
            </section>

            <section className="player-private-card">
              <p className="eyebrow">TYLKO DLA CIEBIE</p>
              <h2>{merlinCharacter ? "Twoja karta do opisu" : privateState ? privateState.private_kind : "Brak prywatnego zadania"}</h2>
              {merlinCharacter ? (
                <div className="merlin-private-card">
                  <small>{merlinCategory}</small>
                  <strong className="merlin-character-name">{merlinCharacter}</strong>
                  <p>Naprowadź osobę ze swojej drużyny. Nie wypowiadaj żadnego z tych trzech słów:</p>
                  <div className="merlin-forbidden-list">
                    {merlinForbiddenWords.map((word, index) => (
                      <span key={`${word}-${index}`}>{word}</span>
                    ))}
                  </div>
                  <small className="merlin-private-warning">Nie pokazuj tego ekranu osobie zgadującej.</small>
                </div>
              ) : privateEntries.length ? (
                <div className="player-private-values">
                  {privateEntries.map(([key, value]) => (
                    <div className="player-private-value" key={key}>
                      <small>{key.replaceAll("_", " ")}</small>
                      <strong>{typeof value === "string" ? value : JSON.stringify(value)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p>Prowadzący wyświetli tu Twoją rolę, hasło lub instrukcję, gdy konkurencja będzie tego wymagać.</p>
              )}
            </section>
            <button
              className="player-leave-button"
              type="button"
              disabled={leaving}
              onClick={() => void handleLeaveRoom()}
            >{leaving ? "Opuszczanie pokoju..." : "Opuść pokój"}</button>
          </>
        )}
      </section>
    </main>
  );
}
