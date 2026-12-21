"use client";

import { useMemo, useState } from "react";
import {
  countPlayersByTeam,
  createTeams,
  distributePlayers,
  type HostMode,
  type HostPersona,
  type Player
} from "@/lib/domain/lobby";
import { hasSupabasePublicEnvironment } from "@/lib/supabase/env";
import { ensureAnonymousSession } from "@/lib/supabase/auth";
import { createRoom } from "@/lib/supabase/room-api";

const MAX_PLAYERS = 32;
const PERSONAS: { id: HostPersona; label: string; detail: string }[] = [
  { id: "showman", label: "Showman", detail: "Energia i wielkie wejścia" },
  { id: "sarkasta", label: "Sarkasta", detail: "Cięta riposta, bez przesady" },
  { id: "gentleman", label: "Gentleman", detail: "Elegancja i subtelna ironia" },
  { id: "bez-litosci", label: "Bez litości", detail: "Więcej napięcia, zero taryfy ulgowej" }
];

export default function Home() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [nickname, setNickname] = useState("");
  const [teamCount, setTeamCount] = useState(2);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [hostMode, setHostMode] = useState<HostMode>("human");
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [persona, setPersona] = useState<HostPersona>("showman");
  const [notice, setNotice] = useState("Dodaj uczestników, aby zbudować lobby.");
  const [showReady, setShowReady] = useState(false);

  const supabaseConfigured = hasSupabasePublicEnvironment();
  const teams = useMemo(() => createTeams(teamCount), [teamCount]);
  const teamCounts = useMemo(
    () => countPlayersByTeam(players, teams),
    [players, teams]
  );

  function addPlayer() {
    const cleanName = nickname.trim();
    if (!cleanName) {
      setNotice("Wpisz pseudonim uczestnika.");
      return;
    }
    if (players.length >= maxPlayers) {
      setNotice(`Osiągnięto limit ${maxPlayers} uczestników tego lobby.`);
      return;
    }
    if (players.some((player) => player.nickname.toLowerCase() === cleanName.toLowerCase())) {
      setNotice("Ten pseudonim jest już zajęty.");
      return;
    }

    setPlayers((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        nickname: cleanName,
        teamId: null
      }
    ]);
    setNickname("");
    setShowReady(false);
    setNotice(`Do lobby dołączył ${cleanName}.`);
  }

  function removePlayer(playerId: string) {
    setPlayers((current) => current.filter((player) => player.id !== playerId));
    setShowReady(false);
  }

  function assignPlayer(playerId: string, teamId: string) {
    setPlayers((current) =>
      current.map((player) => player.id === playerId ? { ...player, teamId } : player)
    );
    setShowReady(false);
  }

  function autoAssign() {
    setPlayers((current) => distributePlayers(current, teams));
    setShowReady(false);
    setNotice("Drużyny rozlosowane. Możesz jeszcze ręcznie zmienić przydział.");
  }

  function resetTeams() {
    setPlayers((current) => current.map((player) => ({ ...player, teamId: null })));
    setShowReady(false);
    setNotice("Przydziały drużyn zostały wyczyszczone.");
  }

  async function startShow() {
    if (supabaseConfigured) {
      setIsCreatingRoom(true);
      setNotice("Tworzę pokój i przygotowuję połączenie...");
      try {
        await ensureAnonymousSession();
        const result = await createRoom({
          maxPlayers,
          teamCount,
          hostMode,
          hostPersona: persona
        });

        if (!result.ok) {
          throw new Error(result.code);
        }

        // The unhashed join PIN is returned once to the creator. Keep it in
        // this browser tab so the host page can display it after navigation.
        sessionStorage.setItem(`zp-host-pin:${result.room_id}`, result.pin);
        sessionStorage.setItem(`zp-studio-key:${result.room_id}`, result.studio_key);
        window.location.assign(`/control-room/${result.room_id}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
        setNotice(`Nie udało się utworzyć pokoju: ${message}`);
        setIsCreatingRoom(false);
      }
      return;
    }

    if (players.length < 2) {
      setNotice("Dodaj co najmniej 2 osoby, aby uruchomić lokalny podgląd.");
      return;
    }
    const unassigned = players.some((player) => !player.teamId);
    if (unassigned) {
      setNotice("Przydziel wszystkich uczestników do drużyn.");
      return;
    }
    setShowReady(true);
    setNotice("Podgląd lokalny gotowy. Do pokoju online potrzebne są dane Supabase.");
  }

  const unassignedCount = players.filter((player) => !player.teamId).length;

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Zero Presji Show — strona główna">
          <span className="brand-mark">ZP</span>
          <span className="brand-copy">
            <strong>ZERO PRESJI</strong>
            <small>SHOW / HOME EDITION</small>
          </span>
        </a>
        <div className="topbar-right">
          <span className="environment-pill"><span /> PROTOTYP LOKALNY</span>
          <span className="version-label">v0.1</span>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> NIECH ZACZNIE SIĘ SHOW</p>
          <h1>Wieczór bez presji.<br /><em>Pod presją.</em></h1>
          <p className="hero-description">
            Zbierz ekipę, podziel drużyny i przygotuj studio. Resztą zajmie się prowadzący.
          </p>
        </div>
        <div className="hero-stamp" aria-hidden="true">
          <span>ZERO</span>
          <strong>PRESJI</strong>
          <small>SHOW TIME</small>
        </div>
      </section>

      <div className="workspace">
        <section className="setup-column">
          <div className="section-heading">
            <div>
              <p className="eyebrow">01 / PRZYGOTOWANIE</p>
              <h2>Ustaw swoje show</h2>
            </div>
            <span className="step-indicator">KROK 1 Z 3</span>
          </div>

          <section className="panel">
            <div className="panel-heading">
              <div className="panel-icon">01</div>
              <div>
                <h3>Ekipa</h3>
                <p>{supabaseConfigured ? "Kto dołączy z telefonu po utworzeniu pokoju?" : "Kto dzisiaj gra w lokalnym podglądzie?"}</p>
              </div>
              <span className="panel-counter">{players.length.toString().padStart(2, "0")} / {maxPlayers}</span>
            </div>

            {supabaseConfigured && (
              <p className="online-lobby-note">
                W trybie online uczestnicy dołączą samodzielnie przez PIN lub QR po utworzeniu pokoju. Ta lista służy wyłącznie do lokalnego podglądu.
              </p>
            )}
            <form
              className="add-player-form"
              onSubmit={(event) => {
                event.preventDefault();
                addPlayer();
              }}
            >
              <label className="sr-only" htmlFor="nickname">Pseudonim gracza</label>
              <input
                id="nickname"
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                maxLength={20}
                placeholder="Wpisz pseudonim uczestnika..."
              />
              <button className="button button-primary add-button" type="submit">
                <span>+</span> Dodaj gracza
              </button>
            </form>

            <div className="player-list">
              {players.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-avatars"><span>?</span><span>?</span><span>?</span></div>
                  <strong>Studio czeka na ekipę</strong>
                  <p>Dodaj pierwszą osobę. Lista uczestników pojawi się tutaj.</p>
                </div>
              ) : (
                players.map((player, index) => (
                  <div className="player-row" key={player.id}>
                    <span className="player-number">{String(index + 1).padStart(2, "0")}</span>
                    <span className="player-avatar">{player.nickname.slice(0, 1).toUpperCase()}</span>
                    <span className="player-name">{player.nickname}</span>
                    <label className="sr-only" htmlFor={`team-${player.id}`}>Drużyna gracza {player.nickname}</label>
                    <select
                      id={`team-${player.id}`}
                      className="team-select"
                      value={player.teamId ?? ""}
                      onChange={(event) => assignPlayer(player.id, event.target.value)}
                    >
                      <option value="">Bez drużyny</option>
                      {teams.map((team) => (
                        <option value={team.id} key={team.id}>{team.name}</option>
                      ))}
                    </select>
                    <button
                      className="remove-player"
                      type="button"
                      onClick={() => removePlayer(player.id)}
                      aria-label={`Usuń gracza ${player.nickname}`}
                      title="Usuń gracza"
                    >×</button>
                  </div>
                ))
              )}
            </div>
            <div className="list-footer">
              <span>{players.length === 1 ? "1 uczestnik" : `${players.length} uczestników`}</span>
              <span>{unassignedCount ? `${unassignedCount} bez drużyny` : players.length ? "Wszyscy przypisani" : "Lista pusta"}</span>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div className="panel-icon">02</div>
              <div>
                <h3>Drużyny</h3>
                <p>Niech rozpocznie się rywalizacja.</p>
              </div>
            </div>
            <div className="field-row">
              <div>
                <label htmlFor="team-count">Liczba drużyn</label>
                <small>Wybierz od 2 do 4 zespołów.</small>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  aria-label="Zmniejsz liczbę drużyn"
                  disabled={teamCount <= 2}
                  onClick={() => {
                    setTeamCount((count) => Math.max(2, count - 1));
                    setPlayers((current) => current.map((player) => ({ ...player, teamId: null })));
                    setShowReady(false);
                  }}
                >−</button>
                <output id="team-count">{teamCount}</output>
                <button
                  type="button"
                  aria-label="Zwiększ liczbę drużyn"
                  disabled={teamCount >= 4}
                  onClick={() => {
                    setTeamCount((count) => Math.min(4, count + 1));
                    setPlayers((current) => current.map((player) => ({ ...player, teamId: null })));
                    setShowReady(false);
                  }}
                >+</button>
              </div>
            </div>
            <div className="field-row capacity-row">
              <div>
                <label htmlFor="max-players">Limit uczestników</label>
                <small>Domyślnie 8, maksymalnie 32 osoby.</small>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  aria-label="Zmniejsz limit uczestników"
                  disabled={maxPlayers <= Math.max(2, players.length)}
                  onClick={() => {
                    setMaxPlayers((count) => Math.max(Math.max(2, players.length), count - 1));
                    setShowReady(false);
                  }}
                >−</button>
                <output id="max-players">{maxPlayers}</output>
                <button
                  type="button"
                  aria-label="Zwiększ limit uczestników"
                  disabled={maxPlayers >= MAX_PLAYERS}
                  onClick={() => {
                    setMaxPlayers((count) => Math.min(MAX_PLAYERS, count + 1));
                    setShowReady(false);
                  }}
                >+</button>
              </div>
            </div>
            <div className="team-summary">
              {teams.map((team, index) => (
                <div className="team-card" key={team.id}>
                  <span className={`team-dot team-dot-${index + 1}`} />
                  <div className="team-card-copy">
                    <strong>{team.name}</strong>
                    <small>{teamCounts[team.id] ?? 0} graczy</small>
                  </div>
                </div>
              ))}
            </div>
            <div className="team-actions">
              <button className="button button-secondary" type="button" onClick={autoAssign} disabled={players.length === 0}>
                <span>⤨</span> Losuj drużyny
              </button>
              <button className="text-button" type="button" onClick={resetTeams} disabled={players.length === 0}>
                Wyczyść przydział
              </button>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div className="panel-icon">03</div>
              <div>
                <h3>Prowadzący</h3>
                <p>Kto przejmie kontrolę nad show?</p>
              </div>
            </div>
            <div className="host-options">
              <button
                type="button"
                className={`host-option ${hostMode === "human" ? "selected" : ""}`}
                onClick={() => setHostMode("human")}
              >
                <span className="host-option-icon">◎</span>
                <span><strong>Człowiek</strong><small>Ty prowadzisz wieczór</small></span>
                <span className="radio-dot" />
              </button>
              <button
                type="button"
                className={`host-option ${hostMode === "pan-presja" ? "selected" : ""}`}
                onClick={() => setHostMode("pan-presja")}
              >
                <span className="host-option-icon pan-icon">P!</span>
                <span><strong>Pan Presja</strong><small>Cyfrowy mistrz ceremonii</small></span>
                <span className="radio-dot" />
              </button>
            </div>
            {hostMode === "pan-presja" && (
              <div className="persona-picker">
                <label htmlFor="persona">Wybierz osobowość Pana Presji</label>
                <div className="persona-grid">
                  {PERSONAS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`persona-option ${persona === item.id ? "selected" : ""}`}
                      onClick={() => setPersona(item.id)}
                    >
                      <span>{item.label}</span>
                      <small>{item.detail}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <div className="launch-area">
            <div className="launch-note">
              <span className="launch-note-icon">✳</span>
              <span>{supabaseConfigured ? "Gotowi? Utwórz pokój i zaproś ekipę." : "Gotowi? Najpierw sprawdź podgląd studia."}</span>
            </div>
            <button type="button" className="button button-launch" onClick={startShow} disabled={isCreatingRoom}>
              {isCreatingRoom ? "Tworzenie pokoju..." : supabaseConfigured ? "Stwórz pokój online" : "Przygotuj podgląd"}
              <span>→</span>
            </button>
            <p className="launch-disclaimer">
              {supabaseConfigured
                ? "Pokój użyje skonfigurowanego projektu Supabase."
                : "Tryb lokalny. Skonfiguruj Supabase, aby połączyć telefony i TV."}
            </p>
          </div>
          <p className="status-message" role="status">{notice}</p>
        </section>

        <aside className="studio-column">
          <div className="studio-heading">
            <div>
              <p className="eyebrow">PODGLĄD NA ŻYWO</p>
              <h2>Studio TV</h2>
            </div>
            <span className="live-indicator"><i /> PREVIEW</span>
          </div>

          <div className="tv-frame">
            <div className="tv-screen">
              <div className="screen-topline">
                <span>ZERO PRESJI SHOW</span>
                <span>HOME EDITION</span>
              </div>
              <div className="screen-center">
                <div className="screen-kicker">WITAMY W PROGRAMIE</div>
                <div className="screen-title">ZERO<br /><em>PRESJI</em></div>
                <div className="screen-rule" />
                <p>{showReady ? "LOBBY GOTOWE. GRAMY!" : "ZA CHWILĘ ZACZYNAMY..."}</p>
              </div>
              <div className="screen-bottom">
                <div>
                  <small>UCZESTNICY</small>
                  <strong>{players.length.toString().padStart(2, "0")}</strong>
                </div>
                <div>
                  <small>DRUŻYNY</small>
                  <strong>{teamCount.toString().padStart(2, "0")}</strong>
                </div>
                <div>
                  <small>PROWADZĄCY</small>
                  <strong>{hostMode === "human" ? "CZŁOWIEK" : "PAN PRESJA"}</strong>
                </div>
              </div>
              <div className="screen-corner screen-corner-left" />
              <div className="screen-corner screen-corner-right" />
            </div>
            <div className="tv-stand"><span /></div>
          </div>

          <div className="studio-roster">
            <div className="roster-heading">
              <h3>Skład wieczoru</h3>
              <span>{players.length} / {MAX_PLAYERS}</span>
            </div>
            {teams.map((team, index) => {
              const members = players.filter((player) => player.teamId === team.id);
              return (
                <div className="roster-team" key={team.id}>
                  <div className="roster-team-heading">
                    <span className={`team-dot team-dot-${index + 1}`} />
                    <strong>{team.name}</strong>
                    <small>{members.length} {members.length === 1 ? "gracz" : "graczy"}</small>
                  </div>
                  {members.length ? (
                    <div className="roster-members">
                      {members.map((player) => <span className="roster-member" key={player.id}>{player.nickname}</span>)}
                    </div>
                  ) : (
                    <p className="roster-empty">Czekamy na zawodników...</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="connection-card">
            <div className="connection-icon">⌁</div>
            <div>
              <strong>Tryb demonstracyjny</strong>
              <p>To podgląd działający w jednej przeglądarce. PIN, QR i połączenie telefonów dodamy w kolejnym etapie.</p>
            </div>
          </div>
        </aside>
      </div>

      <footer className="footer">
        <span>ZERO PRESJI SHOW <b>·</b> PROJEKT W ROZWOJU</span>
        <span>NAJPIERW ZASADY. POTEM PRESJA.</span>
      </footer>
    </main>
  );
}
