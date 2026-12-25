"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const [headphoneMusicOn, setHeadphoneMusicOn] = useState(false);
  const [audioError, setAudioError] = useState("");
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioIntervalRef = useRef<number | null>(null);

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

  function stopHeadphoneMusic() {
    if (audioIntervalRef.current !== null) {
      window.clearInterval(audioIntervalRef.current);
      audioIntervalRef.current = null;
    }
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== "closed") {
      void context.close();
    }
    setHeadphoneMusicOn(false);
  }

  async function startHeadphoneMusic() {
    try {
      setAudioError("");
      if (audioContextRef.current) stopHeadphoneMusic();
      const context = new AudioContext();
      audioContextRef.current = context;
      await context.resume();
      const master = context.createGain();
      master.gain.value = 0.42;
      master.connect(context.destination);

      const chords = [
        [261.63, 329.63, 392.0],
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 246.94, 293.66]
      ];
      const melody = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392.0];
      let beat = 0;
      const playNote = (frequency: number, startAt: number, duration: number, volume: number, type: OscillatorType) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(startAt);
        oscillator.stop(startAt + duration + 0.03);
      };
      const tick = () => {
        const now = context.currentTime + 0.02;
        const chord = chords[Math.floor(beat / 8) % chords.length];
        if (beat % 8 === 0) {
          chord.forEach((frequency) => playNote(frequency, now, 1.35, 0.075, "triangle"));
          playNote(chord[0] / 2, now, 0.32, 0.18, "sine");
        }
        playNote(melody[beat % melody.length], now, 0.24, 0.07, "sine");
        if (beat % 2 === 0) playNote(65.41, now, 0.12, 0.22, "sine");
        beat += 1;
      };
      tick();
      audioIntervalRef.current = window.setInterval(tick, 375);
      setHeadphoneMusicOn(true);
    } catch {
      stopHeadphoneMusic();
      setAudioError("Nie udało się uruchomić dźwięku. Sprawdź ustawienia przeglądarki.");
    }
  }

  useEffect(() => () => {
    if (audioIntervalRef.current !== null) window.clearInterval(audioIntervalRef.current);
    const context = audioContextRef.current;
    if (context && context.state !== "closed") void context.close();
  }, []);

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
  const ustaPayload = privateState && ["usta-usta", "usta-usta-role"].includes(privateState.private_kind)
    ? privateState.private_payload
    : null;
  const ustaRole = typeof ustaPayload?.role === "string"
    ? ustaPayload.role
    : typeof ustaPayload?.player_role === "string" ? ustaPayload.player_role : "";
  const ustaPrompt = typeof ustaPayload?.prompt === "string"
    ? ustaPayload.prompt
    : typeof ustaPayload?.phrase === "string" ? ustaPayload.phrase : "";
  const revolverPayload = privateState?.private_kind === "revolver" ? privateState.private_payload : null;
  const revolverSecretWord = typeof revolverPayload?.secret_word === "string" ? revolverPayload.secret_word : "";
  const graNaPPayload = privateState?.private_kind === "gra-na-p" ? privateState.private_payload : null;
  const graNaPTarget = typeof graNaPPayload?.target_word === "string" ? graNaPPayload.target_word : "";
  const cichoTamPayload = privateState?.private_kind === "cicho-tam" ? privateState.private_payload : null;
  const cichoTamTarget = typeof cichoTamPayload?.target_text === "string" ? cichoTamPayload.target_text : "";
  const szpiegPayload = privateState?.private_kind === "szpieg" ? privateState.private_payload : null;
  const szpiegRole = typeof szpiegPayload?.role === "string" ? szpiegPayload.role : "";
  const szpiegLocation = typeof szpiegPayload?.location === "string" ? szpiegPayload.location : "";
  const bombaPayload = privateState?.private_kind === "bomba" ? privateState.private_payload : null;
  const bombaRole = typeof bombaPayload?.role === "string" ? bombaPayload.role : "";
  const bombaPrompt = typeof bombaPayload?.prompt === "string" ? bombaPayload.prompt : "";
  const bombaInstruction = typeof bombaPayload?.instruction === "string" ? bombaPayload.instruction : "";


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
              <p className="eyebrow">PROGRAM WIECZORU</p>
              <div className="player-score-list">
                {room.enabled_competitions.map((key) => {
                  const title = ({
                    "merlin-monroe": "Merlin, Monro",
                    "szpieg": "Szpieg",
                    "zero-presji-final-bomb": "Bomba",
                    "gra-na-p": "Gra na P",
                    "rewolwer": "Rewolwer",
                    "ciche-tam": "Cicho tam",
                    "gra-nerda": "Gra Nerda",
                    "usta-usta": "Usta Usta"
                  } as Record<string, string>)[key] ?? key;
                  return <div className="player-score-line" key={key}><strong>{title}</strong><span>W PROGRAMIE</span></div>;
                })}
              </div>
            </section>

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
              <h2>{merlinCharacter ? "Twoja karta do opisu" : privateState && privateState.private_kind !== "none" ? privateState.private_kind : "Brak prywatnego zadania"}</h2>
              {szpiegPayload ? (
                <div className="merlin-private-card">
                  <small>KONKURENCJA / SZPIEG</small>
                  {szpiegRole === "spy" ? (
                    <>
                      <strong className="merlin-character-name">JESTEŚ SZPIEGIEM</strong>
                      <p>Nie znasz tajnej lokalizacji. Słuchaj odpowiedzi pozostałych i spróbuj odkryć hasło, nie zdradzając swojej roli.</p>
                    </>
                  ) : (
                    <>
                      <strong className="merlin-character-name">TWOJA TAJNA LOKALIZACJA</strong>
                      <div className="merlin-character-name">{szpiegLocation}</div>
                      <p>Odpowiadaj naturalnie na pytania prowadzącego. Nie ułatwiaj szpiegowi odgadnięcia lokalizacji.</p>
                    </>
                  )}
                  <small className="merlin-private-warning">Nie pokazuj swojej karty innym graczom.</small>
                </div>
              ) : graNaPPayload ? (
                <div className="merlin-private-card">
                  <small>KONKURENCJA / GRA NA P</small>
                  <strong className="merlin-character-name">Twoje hasło</strong>
                  <div className="merlin-character-name">{graNaPTarget}</div>
                  <p>Naprowadzaj swoją drużynę wyłącznie słowami zaczynającymi się na literę P. Każde słowo w podpowiedzi musi zaczynać się na P.</p>
                  <small className="merlin-private-warning">Jeśli użyjesz słowa spoza P, aktualne hasło przepada i dostajesz nowe. Nie ma za to dodatkowej kary punktowej.</small>
                </div>
              ) : cichoTamPayload ? (
                <div className="merlin-private-card">
                  <small>KONKURENCJA / CICHO TAM</small>
                  <strong className="merlin-character-name">Pokaż to hasło</strong>
                  <div className="merlin-character-name">{cichoTamTarget}</div>
                  <p>Pokazuj i odgrywaj hasło wyłącznie ruchem. Nie mów, nie wydawaj dźwięków i nie rysuj. Twoja drużyna ma 60 sekund na odgadywanie kolejnych haseł.</p>
                  <small className="merlin-private-warning">Hasło jest widoczne tylko na Twoim telefonie. Nie pokazuj ekranu drużynie.</small>
                </div>
              ) : bombaPayload ? (
                <div className="merlin-private-card">
                  <small>KONKURENCJA / BOMBA — FINAŁ</small>
                  {bombaRole === "describer" ? (
                    <>
                      <strong className="merlin-character-name">{bombaPrompt}</strong>
                      <p>Opisujesz hasło wyłącznie słowami. Nie używaj słów z hasła ani ich odmian. Nie gestykuluj i niczego nie pokazuj — reszta Twojej drużyny zgaduje.</p>
                      <small className="merlin-private-warning">To hasło jest tajne. Nie pokazuj ekranu pozostałym graczom.</small>
                    </>
                  ) : bombaRole === "guesser" ? (
                    <>
                      <strong className="merlin-character-name">Twoja drużyna trzyma bombę</strong>
                      <p>{bombaInstruction || "Zgaduj wspólnie z pozostałymi członkami drużyny. Hasło zna tylko opisujący."}</p>
                    </>
                  ) : (
                    <>
                      <strong className="merlin-character-name">Czekacie na bombę</strong>
                      <p>{bombaInstruction || "Bomba jest u przeciwników. Przygotujcie się do wspólnego zgadywania, gdy przejmie ją Wasza drużyna."}</p>
                    </>
                  )}
                </div>
              ) : ustaPayload ? (
                <div className="merlin-private-card">
                  <small>KONKURENCJA / USTA USTA</small>
                  {ustaRole === "guesser" || ustaRole === "zgadujacy" ? (
                    <>
                      <strong className="merlin-character-name">Załóż słuchawki</strong>
                      <p>Włącz dźwięk na telefonie i zgaduj słowa odczytywane z ruchu ust. Osoba pokazująca nie może mówić ani gestykulować.</p>
                      <button className="button button-launch" type="button" onClick={() => headphoneMusicOn ? stopHeadphoneMusic() : void startHeadphoneMusic()}>
                        {headphoneMusicOn ? "Wyłącz muzykę" : "Włącz muzykę w słuchawkach"}
                      </button>
                      {audioError && <small role="alert">{audioError}</small>}
                      <small className="merlin-private-warning">Ustaw głośność tak, aby nie słyszeć wypowiadanych słów.</small>
                    </>
                  ) : ustaRole === "mouther" || ustaRole === "pokazujacy" ? (
                    <>
                      <strong className="merlin-character-name">Pokaż hasło bez mówienia</strong>
                      <p>Nie wydawaj dźwięków i nie używaj gestów. Przekazuj wyłącznie ruchem ust.</p>
                      {ustaPrompt && <div className="merlin-character-name">{ustaPrompt}</div>}
                      <small className="merlin-private-warning">Nie pokazuj hasła osobie zgadującej poza ruchem ust.</small>
                    </>
                  ) : (
                    <p>Prowadzący przypisze Ci rolę i instrukcję przed rozpoczęciem tury.</p>
                  )}
                </div>
              ) : revolverPayload ? (
                <div className="merlin-private-card">
                  <small>KONKURENCJA / REWOLWER</small>
                  <strong className="merlin-character-name">Twoje tajne hasło</strong>
                  <div className="merlin-character-name">{revolverSecretWord}</div>
                  <p>Jesteś podpowiadającym swojej drużyny. Podawaj wyłącznie jednowyrazowe skojarzenia zgodnie z zasadami gry.</p>
                  <small className="merlin-private-warning">Nie pokazuj tego ekranu osobom zgadującym. Hasło jest takie samo dla obu podpowiadających.</small>
                </div>
              ) : merlinCharacter ? (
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
