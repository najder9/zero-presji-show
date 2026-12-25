"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { RoomPlayer, RoomPublicState } from "@/lib/domain/room";
import { competitionCatalog } from "@/lib/content/competition-catalog";
import type { Team } from "@/lib/domain/lobby";
import { authorizeStudio, getActiveCompetitionRun, getActiveMerlinTurn, getServerClockOffsetMs, getRoomPublicState, getRoomRoster, getRoomScores, getRecentRoomEvents, subscribeToRoom, type RoomEvent, type PersistedCompetitionRun, type PersistedMerlinTurn, type TeamScore } from "@/lib/supabase/room-api";
import { ensureAnonymousSession } from "@/lib/supabase/auth";
import { formatRemainingTime, getPersistedRemainingMs } from "@/lib/game-engine/persisted-clock";

const STATUS_LABELS: Record<RoomPublicState["status"], string> = {
  lobby: "OCZEKIWANIE NA GRACZY",
  in_progress: "SHOW W TRAKCIE",
  paused: "CHWILA PRZERWY",
  finished: "KONIEC WIECZORU"
};

export default function StudioPage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;

  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [scores, setScores] = useState<TeamScore[]>([]);
  const [roomEvents, setRoomEvents] = useState<RoomEvent[]>([]);
  const [activeRun, setActiveRun] = useState<PersistedCompetitionRun | null>(null);
  const [activeMerlinTurn, setActiveMerlinTurn] = useState<PersistedMerlinTurn | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [nextRoom, roster, nextScores, nextEvents, nextRun, nextMerlinTurn, serverClockOffset] = await Promise.all([
      getRoomPublicState(roomId),
      getRoomRoster(roomId),
      getRoomScores(roomId),
      getRecentRoomEvents(roomId, 50),
      getActiveCompetitionRun(roomId),
      getActiveMerlinTurn(roomId),
      getServerClockOffsetMs().catch(() => 0)
    ]);
    setRoom(nextRoom);
    setPlayers(roster.players);
    setTeams(roster.teams);
    setScores(nextScores);
    setRoomEvents(nextEvents);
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
    let unsubscribe: (() => void) | undefined;

    async function connect() {
      try {
        await ensureAnonymousSession();
        if (!active) return;

        const studioKey = window.location.hash.slice(1)
          || sessionStorage.getItem(`zp-studio-key:${roomId}`);

        if (studioKey) {
          const authorization = await authorizeStudio(roomId, studioKey);
          if (!authorization.ok) {
            throw new Error(authorization.code ?? "Nieprawidłowy klucz ekranu TV.");
          }
          sessionStorage.setItem(`zp-studio-key:${roomId}`, studioKey);
          window.history.replaceState(null, "", window.location.pathname);
        }

        await refresh();
        if (!active) return;

        setLoading(false);
        unsubscribe = subscribeToRoom(roomId, () => {
          void refresh().catch((cause: unknown) => {
            if (active) setError(cause instanceof Error ? cause.message : "Utracono połączenie z pokojem.");
          });
        });
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Nie udało się odczytać pokoju.");
          setLoading(false);
        }
      }
    }

    void connect();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [refresh, roomId]);

  const revolverEvents = roomEvents
    .filter((event) => event.event_type.startsWith("revolver_"))
    .sort((a, b) => a.id - b.id);
  const latestRevolverPrepared = [...revolverEvents].reverse()
    .find((event) => event.event_type === "revolver_round_prepared");
  const latestRevolverRoundEvents = latestRevolverPrepared
    ? revolverEvents.filter((event) => event.id >= latestRevolverPrepared.id)
    : [];
  const latestRevolverEvent = latestRevolverRoundEvents[latestRevolverRoundEvents.length - 1];
  const revolverPayload = latestRevolverPrepared?.public_payload ?? {};
  const revolverActiveIndex = latestRevolverEvent?.event_type === "revolver_attempt_missed" &&
    latestRevolverEvent.public_payload.active_team_index === 1 ? 1 : 0;
  const revolverWinnerId = latestRevolverEvent?.event_type === "revolver_round_completed" &&
    typeof latestRevolverEvent.public_payload.winner_team_id === "string"
    ? latestRevolverEvent.public_payload.winner_team_id : null;
  const revolverActiveTeamId = revolverActiveIndex === 0
    ? revolverPayload.team_one_id : revolverPayload.team_two_id;
  const revolverAttempts = latestRevolverEvent && typeof latestRevolverEvent.public_payload.attempt_count === "number"
    ? latestRevolverEvent.public_payload.attempt_count : 0;

  const nerdEvents = roomEvents.filter((event) => event.event_type.startsWith("nerd_"))
    .sort((a, b) => a.id - b.id);
  const latestNerdPrepared = [...nerdEvents].reverse()
    .find((event) => event.event_type === "nerd_round_prepared");
  const latestNerdRoundEvents = latestNerdPrepared
    ? nerdEvents.filter((event) => event.id >= latestNerdPrepared.id)
    : [];
  const latestNerdEvent = latestNerdRoundEvents[latestNerdRoundEvents.length - 1];
  const nerdBasePayload = latestNerdPrepared?.public_payload ?? {};
  const nerdLivePayload = latestNerdEvent?.public_payload ?? nerdBasePayload;
  const nerdActiveIndex = nerdLivePayload.active_team_index === 1 ? 1 : 0;
  const nerdStartedAt = typeof nerdLivePayload.turn_started_at === "string"
    ? Date.parse(nerdLivePayload.turn_started_at) : Date.now();
  const nerdElapsed = Math.max(0, clockNow + clockOffsetMs - nerdStartedAt);
  const nerdRemainingOneBase = typeof nerdLivePayload.remaining_ms_one === "number"
    ? nerdLivePayload.remaining_ms_one : 20_000;
  const nerdRemainingTwoBase = typeof nerdLivePayload.remaining_ms_two === "number"
    ? nerdLivePayload.remaining_ms_two : 20_000;
  const nerdRemainingOne = Math.max(0, nerdRemainingOneBase - (nerdActiveIndex === 0 && latestNerdEvent?.event_type !== "nerd_round_completed" ? nerdElapsed : 0));
  const nerdRemainingTwo = Math.max(0, nerdRemainingTwoBase - (nerdActiveIndex === 1 && latestNerdEvent?.event_type !== "nerd_round_completed" ? nerdElapsed : 0));
  const nerdWinnerId = latestNerdEvent?.event_type === "nerd_round_completed" &&
    typeof nerdLivePayload.winner_team_id === "string" ? nerdLivePayload.winner_team_id : null;
  const nerdAttemptCount = typeof nerdLivePayload.attempt_count === "number" ? nerdLivePayload.attempt_count : 0;

  const bombaEvents = roomEvents.filter((event) => event.event_type.startsWith("bomba_"))
    .sort((a, b) => a.id - b.id);
  const latestBombaPrepared = [...bombaEvents].reverse()
    .find((event) => event.event_type === "bomba_round_prepared");
  const latestBombaRoundEvents = latestBombaPrepared
    ? bombaEvents.filter((event) => event.id >= latestBombaPrepared.id)
    : [];
  const latestBombaEvent = latestBombaRoundEvents[latestBombaRoundEvents.length - 1];
  const bombaBasePayload = latestBombaPrepared?.public_payload ?? {};
  const bombaLivePayload = latestBombaEvent?.public_payload ?? bombaBasePayload;
  const bombaActiveIndex = bombaLivePayload.active_team_index === 1 ? 1 : 0;
  const bombaActiveTurnStartedAt = typeof bombaLivePayload.active_turn_started_at === "string"
    ? Date.parse(bombaLivePayload.active_turn_started_at) : Date.now();
  const bombaElapsed = Math.max(0, clockNow + clockOffsetMs - bombaActiveTurnStartedAt);
  const bombaRemainingOneBase = typeof bombaLivePayload.remaining_ms_one === "number"
    ? bombaLivePayload.remaining_ms_one : 60_000;
  const bombaRemainingTwoBase = typeof bombaLivePayload.remaining_ms_two === "number"
    ? bombaLivePayload.remaining_ms_two : 60_000;
  const bombaCompleted = latestBombaEvent?.event_type === "bomba_round_completed";
  const bombaRemainingOne = bombaCompleted ? bombaRemainingOneBase
    : Math.max(0, bombaRemainingOneBase - (bombaActiveIndex === 0 ? bombaElapsed : 0));
  const bombaRemainingTwo = bombaCompleted ? bombaRemainingTwoBase
    : Math.max(0, bombaRemainingTwoBase - (bombaActiveIndex === 1 ? bombaElapsed : 0));
  const bombaRemainingMs = bombaActiveIndex === 0 ? bombaRemainingOne : bombaRemainingTwo;
  const bombaWinnerId = bombaCompleted && typeof bombaLivePayload.winner_team_id === "string"
    ? bombaLivePayload.winner_team_id : null;
  const bombaAttempts = typeof bombaLivePayload.attempt_count === "number"
    ? bombaLivePayload.attempt_count : 0;
  const szpiegEvents = roomEvents.filter((event) => event.event_type.startsWith("szpieg_")).sort((a,b)=>a.id-b.id);
  const latestSzpiegPrepared = [...szpiegEvents].reverse().find((event)=>event.event_type==="szpieg_round_prepared");
  const latestSzpiegEvent = latestSzpiegPrepared ? szpiegEvents.filter((event)=>event.id>=latestSzpiegPrepared.id).slice(-1)[0] : null;
  const szpiegCompleted = latestSzpiegEvent?.event_type==="szpieg_round_completed";
  const szpiegRoundNumber = typeof latestSzpiegPrepared?.public_payload.round_number==="number" ? latestSzpiegPrepared.public_payload.round_number : 0;
  const szpiegPlayerCount = typeof latestSzpiegPrepared?.public_payload.player_count==="number" ? latestSzpiegPrepared.public_payload.player_count : 0;
  const szpiegActivityEvents = latestSzpiegPrepared
    ? szpiegEvents.filter((event) => event.id > latestSzpiegPrepared.id && event.event_type === "szpieg_activity" && event.public_payload.round_number === szpiegRoundNumber)
    : [];
  const szpiegRevealPayload = szpiegCompleted ? latestSzpiegEvent?.public_payload ?? {} : {};

  const cichoTamEvents = roomEvents.filter((event) => event.event_type.startsWith("cicho_tam_")).sort((a,b)=>a.id-b.id);
  const latestCichoTamPrepared = [...cichoTamEvents].reverse().find((event)=>event.event_type==="cicho_tam_round_prepared");
  const latestCichoTamRoundEvents = latestCichoTamPrepared ? cichoTamEvents.filter((event)=>event.id>=latestCichoTamPrepared.id) : [];
  const latestCichoTamEvent = latestCichoTamRoundEvents[latestCichoTamRoundEvents.length-1];
  const cichoTamBasePayload = latestCichoTamPrepared?.public_payload ?? {};
  const cichoTamLivePayload = latestCichoTamEvent?.public_payload ?? cichoTamBasePayload;
  const cichoTamStartedAt = typeof cichoTamLivePayload.started_at==="string" ? Date.parse(cichoTamLivePayload.started_at) : Date.now();
  const cichoTamDurationMs = typeof cichoTamLivePayload.duration_ms==="number" ? cichoTamLivePayload.duration_ms : 60_000;
  const cichoTamCompleted = latestCichoTamEvent?.event_type==="cicho_tam_round_completed";
  const cichoTamRemainingMs = cichoTamCompleted ? 0 : Math.max(0,cichoTamDurationMs-Math.max(0,clockNow+clockOffsetMs-cichoTamStartedAt));
  const cichoTamCorrectCount = typeof cichoTamLivePayload.correct_count==="number" ? cichoTamLivePayload.correct_count : 0;
  const graNaPEvents = roomEvents.filter((event) => event.event_type.startsWith("gra_na_p_"))
    .sort((a, b) => a.id - b.id);
  const latestGraNaPPrepared = [...graNaPEvents].reverse()
    .find((event) => event.event_type === "gra_na_p_round_prepared");
  const latestGraNaPRoundEvents = latestGraNaPPrepared
    ? graNaPEvents.filter((event) => event.id >= latestGraNaPPrepared.id)
    : [];
  const latestGraNaPEvent = latestGraNaPRoundEvents[latestGraNaPRoundEvents.length - 1];
  const graNaPBasePayload = latestGraNaPPrepared?.public_payload ?? {};
  const graNaPLivePayload = latestGraNaPEvent?.public_payload ?? graNaPBasePayload;
  const graNaPStartedAt = typeof graNaPLivePayload.started_at === "string"
    ? Date.parse(graNaPLivePayload.started_at) : Date.now();
  const graNaPDurationMs = typeof graNaPLivePayload.duration_ms === "number"
    ? graNaPLivePayload.duration_ms : 60_000;
  const graNaPCompleted = latestGraNaPEvent?.event_type === "gra_na_p_round_completed";
  const graNaPRemainingMs = graNaPCompleted ? 0
    : Math.max(0, graNaPDurationMs - Math.max(0, clockNow + clockOffsetMs - graNaPStartedAt));
  const graNaPCorrectCount = typeof graNaPLivePayload.correct_count === "number"
    ? graNaPLivePayload.correct_count : 0;
  const graNaPForfeitedCount = typeof graNaPLivePayload.forfeited_count === "number"
    ? graNaPLivePayload.forfeited_count : 0;


  if (error && !room) {
    return (
      <main className="tv-studio-page">
        <div className="tv-studio-error">
          <span className="brand-mark">ZP</span>
          <h1>Studio chwilowo niedostępne.</h1>
          <p>{error}</p>
          <a href="/">Wróć do strony głównej</a>
        </div>
      </main>
    );
  }

  return (
    <main className="tv-studio-page">
      <header className="tv-studio-header">
        <div className="tv-brand">
          <span className="brand-mark">ZP</span>
          <span>ZERO PRESJI <b>SHOW</b></span>
        </div>
        <div className="tv-live">
          <i /> {room ? STATUS_LABELS[room.status] : "ŁĄCZENIE ZE STUDIEM"}
        </div>
      </header>

      <section className="tv-studio-main">
        <div className="tv-studio-eyebrow">HOME EDITION / WIECZÓR GRY</div>
        <h1>ZERO<br /><em>PRESJI</em></h1>
        <div className="tv-studio-divider" />
        <p className="tv-studio-subtitle">
          {loading
            ? "Przygotowujemy studio..."
            : activeRun
              ? `${activeRun.phase_label.toUpperCase()} · RUNDA ${activeRun.round_number}`
              : room?.status === "lobby"
                ? "ZBIERAMY EKIPĘ. ZA CHWILĘ ZACZYNAMY."
                : room?.status === "in_progress"
                  ? "CZAS NA GRĘ. ZERO TARYFY ULGOWEJ."
                  : room?.status === "paused"
                    ? "ODDYCHAJCIE. ZARAZ WRACAMY."
                    : "DZIĘKUJEMY ZA WSPÓLNĄ GRĘ."}
        </p>
        {activeRun && activeRun.active_turn_index !== null && (
          <p className="tv-studio-turn">
            TERAZ: {players.find((player) => player.id === activeRun.turn_order[activeRun.active_turn_index!])?.nickname ?? "NASTĘPNY GRACZ"}
          </p>
        )}
        {activeRun && (
          <div className={`tv-studio-timer ${activeRun.status === "paused" ? "is-paused" : ""}`}>
            <span>{activeRun.status === "paused" ? "PAUZA" : activeRun.status === "ready" ? "GOTOWI?" : activeRun.status === "completed" ? "KONIEC" : "POZOSTAŁO"}</span>
            <strong>{formatRemainingTime(getPersistedRemainingMs(activeRun, clockNow + clockOffsetMs))}</strong>
          </div>
        )}
      </section>

      {room && (
        <section className="tv-studio-roster tv-competition-lineup">
          <div className="tv-roster-topline">
            <span>DZISIEJSZY PROGRAM</span>
            <strong>{room.enabled_competitions.length} KONKURENCJI</strong>
          </div>
          <div className="tv-team-grid">
            {room.enabled_competitions.map((key) => {
              const competition = competitionCatalog.find((item) => item.key === key);
              return competition ? (
                <div className="tv-team-card" key={key}>
                  <div className="tv-team-name"><strong>{competition.title}</strong></div>
                </div>
              ) : null;
            })}
          </div>
        </section>
      )}

      {latestNerdPrepared && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline">
            <span>GRA NERDA / ZEGARY SZACHOWE</span>
            <strong>{nerdWinnerId ? "RUNDA ZAKOŃCZONA" : "WARIANT B"}</strong>
          </div>
          <div className="tv-studio-turn">{String(nerdBasePayload.question ?? "PYTANIE OTWARTE")}</div>
          <div className="tv-team-grid">
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === nerdBasePayload.team_one_id)?.name ?? "DRUŻYNA 1"}</strong></div>
              <div className="tv-studio-timer"><span>ZEGAR 1</span><strong>{formatRemainingTime(nerdRemainingOne)}</strong></div>
            </div>
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === nerdBasePayload.team_two_id)?.name ?? "DRUŻYNA 2"}</strong></div>
              <div className="tv-studio-timer"><span>ZEGAR 2</span><strong>{formatRemainingTime(nerdRemainingTwo)}</strong></div>
            </div>
          </div>
          <div className="tv-roster-topline">
            <span>{nerdWinnerId
              ? `WYGRYWA ${teams.find((team) => team.id === nerdWinnerId)?.name ?? "DRUŻYNA"}`
              : `TERAZ ODPOWIADA: ${teams.find((team) => team.id === (nerdActiveIndex === 0 ? nerdBasePayload.team_one_id : nerdBasePayload.team_two_id))?.name ?? "DRUŻYNA"}`}</span>
            <strong>{nerdAttemptCount} PRÓB</strong>
          </div>
        </section>
      )}

      {latestSzpiegPrepared && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline"><span>SZPIEG / TAJNE ROZDANIE</span><strong>{szpiegCompleted ? "ROZDANIE ZAKOŃCZONE" : "ROLE ROZDANE"}</strong></div>
          <div className="tv-studio-turn">RUNDA {szpiegRoundNumber}</div>
          <div className="tv-roster-topline"><span>UCZESTNICY Z KARTAMI</span><strong>{szpiegPlayerCount}</strong></div>
          {szpiegCompleted ? (
            <>
              <div className="tv-roster-topline"><span>SZPIEG</span><strong>{players.find((player) => player.id === szpiegRevealPayload.spy_player_id)?.nickname ?? "UJAWNIONY"}</strong></div>
              <div className="tv-roster-topline"><span>TAJNA LOKALIZACJA</span><strong>{typeof szpiegRevealPayload.location === "string" ? szpiegRevealPayload.location : "—"}</strong></div>
              {typeof szpiegRevealPayload.winner_team_id === "string" && (
                <div className="tv-roster-topline"><span>ZWYCIĘZCA · +5 PKT</span><strong>{teams.find((team) => team.id === szpiegRevealPayload.winner_team_id)?.name ?? "DRUŻYNA"}</strong></div>
              )}
              {typeof szpiegRevealPayload.reason === "string" && <p className="room-hint">{szpiegRevealPayload.reason}</p>}
            </>
          ) : (
            <p className="room-hint">Sprawdźcie prywatne karty na telefonach. Studio nie ujawnia szpiega ani tajnej lokalizacji.</p>
          )}
          {szpiegActivityEvents.length > 0 && (
            <div className="tv-team-players">
              {szpiegActivityEvents.slice(-5).map((event) => {
                const payload = event.public_payload;
                const action = payload.action_type === "question" ? "PYTANIE" : payload.action_type === "answer" ? "ODPOWIEDŹ" : payload.action_type === "spy_guess" ? "STRZAŁ SZPIEGA" : "WSKAZANIE SZPIEGA";
                return <div key={event.id}><strong>{action}</strong> · {typeof payload.actor_nickname === "string" ? payload.actor_nickname : "PROWADZĄCY"}: {typeof payload.content === "string" ? payload.content : ""}</div>;
              })}
            </div>
          )}
        </section>
      )}
      {latestCichoTamPrepared && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline"><span>CICHO TAM / POKAZYWANIE</span><strong>{cichoTamCompleted ? "MINUTA ZAKOŃCZONA" : "60 SEKUND"}</strong></div>
          <div className="tv-studio-turn">{cichoTamCompleted ? "KONIEC CZASU" : formatRemainingTime(cichoTamRemainingMs)}</div>
          <div className="tv-team-grid"><div className="tv-team-card">
            <div className="tv-team-name"><strong>{teams.find((team)=>team.id===cichoTamBasePayload.team_id)?.name ?? "DRUŻYNA"}</strong></div>
            <div className="tv-team-players"><span>Pokazuje: {players.find((player)=>player.id===cichoTamLivePayload.actor_player_id)?.nickname ?? "—"}</span></div>
          </div></div>
          <div className="tv-roster-topline"><span>ODGADNIĘTE HASŁA</span><strong>{cichoTamCorrectCount} PKT</strong></div>
        </section>
      )}

      {latestGraNaPPrepared && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline">
            <span>GRA NA P / RUNDA PODPOWIADAJĄCEGO</span>
            <strong>{graNaPCompleted ? "MINUTA ZAKOŃCZONA" : "60 SEKUND"}</strong>
          </div>
          <div className="tv-studio-turn">
            {graNaPCompleted ? "KONIEC CZASU" : formatRemainingTime(graNaPRemainingMs)}
          </div>
          <div className="tv-team-grid">
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === graNaPBasePayload.team_id)?.name ?? "DRUŻYNA"}</strong></div>
              <div className="tv-team-players">
                <span>Podpowiada: {players.find((player) => player.id === graNaPLivePayload.clue_giver_id)?.nickname ?? "—"}</span>
              </div>
            </div>
          </div>
          <div className="tv-roster-topline">
            <span>ZALICZONE HASŁA / UTRACONE</span>
            <strong>{graNaPCorrectCount} / {graNaPForfeitedCount}</strong>
          </div>
        </section>
      )}

      {latestBombaPrepared && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline">
            <span>BOMBA / WIELKI FINAŁ</span>
            <strong>{bombaWinnerId ? "CAŁE SHOW ROZSTRZYGNIĘTE" : "BOMBA W RUCHU"}</strong>
          </div>
          <div className="tv-studio-turn">
            {bombaWinnerId
              ? `WYGRYWA ${teams.find((team) => team.id === bombaWinnerId)?.name ?? "DRUŻYNA"}`
              : `BOMBA U ${teams.find((team) => team.id === (bombaActiveIndex === 0 ? bombaBasePayload.team_one_id : bombaBasePayload.team_two_id))?.name ?? "DRUŻYNY"} · ${formatRemainingTime(bombaRemainingMs)}`}
          </div>
          <div className="tv-team-grid">
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === bombaBasePayload.team_one_id)?.name ?? "DRUŻYNA 1"}</strong></div>
              <div className="tv-studio-timer"><span>ZEGAR DRUŻYNY 1 {bombaActiveIndex === 0 && !bombaWinnerId ? "· AKTYWNY" : ""}</span><strong>{formatRemainingTime(bombaRemainingOne)}</strong></div>
              <div className="tv-team-players">
                <span>{bombaActiveIndex === 0 && !bombaWinnerId ? "TRZYMA BOMBĘ" : "CZEKA"}</span>
                <span>Opisuje: {players.find((player) => player.id === (bombaLivePayload.describer_one_id ?? bombaBasePayload.describer_one_id))?.nickname ?? "—"}</span>
                <span>Reszta drużyny zgaduje</span>
              </div>
            </div>
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === bombaBasePayload.team_two_id)?.name ?? "DRUŻYNA 2"}</strong></div>
              <div className="tv-studio-timer"><span>ZEGAR DRUŻYNY 2 {bombaActiveIndex === 1 && !bombaWinnerId ? "· AKTYWNY" : ""}</span><strong>{formatRemainingTime(bombaRemainingTwo)}</strong></div>
              <div className="tv-team-players">
                <span>{bombaActiveIndex === 1 && !bombaWinnerId ? "TRZYMA BOMBĘ" : "CZEKA"}</span>
                <span>Opisuje: {players.find((player) => player.id === (bombaLivePayload.describer_two_id ?? bombaBasePayload.describer_two_id))?.nickname ?? "—"}</span>
                <span>Reszta drużyny zgaduje</span>
              </div>
            </div>
          </div>
          <div className="tv-roster-topline">
            <span>ODGADNIĘTE HASŁA</span>
            <strong>{typeof bombaLivePayload.prompts_used === "number" ? bombaLivePayload.prompts_used : 1}</strong>
          </div>
        </section>
      )}

      {latestRevolverPrepared && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline">
            <span>REWOLWER / POJEDYNEK DRUŻYN</span>
            <strong>{revolverWinnerId ? "RUNDA ZAKOŃCZONA" : "BEZ LIMITU CZASU"}</strong>
          </div>
          <div className="tv-studio-turn">
            {revolverWinnerId
              ? `WYGRYWA ${teams.find((team) => team.id === revolverWinnerId)?.name ?? "DRUŻYNA"}`
              : `TERAZ PRÓBUJE: ${teams.find((team) => team.id === revolverActiveTeamId)?.name ?? "DRUŻYNA"}`}
          </div>
          <div className="tv-team-grid">
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === revolverPayload.team_one_id)?.name ?? "DRUŻYNA 1"}</strong></div>
              <div className="tv-team-players">
                <span>Podpowiada: {players.find((player) => player.id === revolverPayload.clue_giver_one_id)?.nickname ?? "—"}</span>
              </div>
            </div>
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>{teams.find((team) => team.id === revolverPayload.team_two_id)?.name ?? "DRUŻYNA 2"}</strong></div>
              <div className="tv-team-players">
                <span>Podpowiada: {players.find((player) => player.id === revolverPayload.clue_giver_two_id)?.nickname ?? "—"}</span>
              </div>
            </div>
          </div>
          <div className="tv-roster-topline"><span>LICZBA PRÓB</span><strong>{revolverAttempts}</strong></div>
        </section>
      )}

      {activeMerlinTurn && (
        <section className="tv-studio-roster tv-merlin-turn-live">
          <div className="tv-roster-topline">
            <span>MERLIN, MONRO / AKTYWNA DRUŻYNA</span>
            <strong>{activeMerlinTurn.status === "paused" ? "PAUZA" : activeMerlinTurn.status === "running" ? "GRA" : "GOTOWI"}</strong>
          </div>
          <div className="tv-studio-turn">
            {teams.find((team) => team.id === activeMerlinTurn.team_id)?.name ?? "DRUŻYNA"}
          </div>
          <div className="tv-team-grid">
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>OPISUJE</strong></div>
              <div className="tv-team-players">
                <span>{players.find((player) => player.id === activeMerlinTurn.describer_player_id)?.nickname ?? activeMerlinTurn.describer_nickname}</span>
              </div>
            </div>
            <div className="tv-team-card">
              <div className="tv-team-name"><strong>ZGADUJE</strong></div>
              <div className="tv-team-players">
                <span>{players.find((player) => player.id === activeMerlinTurn.guesser_player_id)?.nickname ?? activeMerlinTurn.guesser_nickname}</span>
              </div>
            </div>
          </div>
          <div className={`tv-studio-timer ${activeMerlinTurn.status === "paused" ? "is-paused" : ""}`}>
            <span>{activeMerlinTurn.status === "paused" ? "PAUZA" : "POZOSTAŁO"}</span>
            <strong>{formatRemainingTime(getPersistedRemainingMs(activeMerlinTurn, clockNow + clockOffsetMs))}</strong>
          </div>
        </section>
      )}

      <section className="tv-studio-roster">
        <div className="tv-roster-topline">
          <span>UCZESTNICY PROGRAMU</span>
          <strong>{players.length.toString().padStart(2, "0")} / {room?.max_players ?? "—"}</strong>
        </div>
        <div className="tv-team-grid">
          {teams.map((team, index) => {
            const members = players.filter((player) => player.team_id === team.id);
            return (
              <div className="tv-team-card" key={team.id}>
                <div className="tv-team-name">
                  <i className={`team-dot team-dot-${index + 1}`} />
                  <strong>{team.name}</strong>
                  <span>{members.length} GR.</span>
                  <b className="tv-team-score">
                    {scores.find((score) => score.team_id === team.id)?.score ?? 0}
                    <small>PKT</small>
                  </b>
                </div>
                {members.length ? (
                  <div className="tv-team-players">
                    {members.map((player) => <span key={player.id}>{player.nickname}</span>)}
                  </div>
                ) : (
                  <p>W oczekiwaniu na graczy...</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <footer className="tv-studio-footer">
        <span>PROWADZĄCY: {room?.host_mode === "pan-presja" ? "PAN PRESJA" : "CZŁOWIEK"}</span>
        <span>{room?.host_mode === "pan-presja" ? room.host_persona.toUpperCase() : "LIVE STUDIO"}</span>
      </footer>

      {error && <p className="tv-studio-connection-warning">{error}</p>}
    </main>
  );
}
