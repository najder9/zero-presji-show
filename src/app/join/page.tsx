"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureAnonymousSession } from "@/lib/supabase/auth";
import { joinRoom } from "@/lib/supabase/room-api";

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_NICKNAME: "Pseudonim musi mieć od 2 do 20 znaków.",
  RATE_LIMITED: "Za dużo nieudanych prób. Odczekaj chwilę.",
  ROOM_NOT_AVAILABLE: "Nie znaleziono aktywnego lobby o takim PIN-ie.",
  ROOM_FULL: "W tym pokoju nie ma już wolnych miejsc.",
  NICKNAME_TAKEN: "Ten pseudonim jest już zajęty w tym pokoju.",
  ALREADY_MEMBER: "Ta przeglądarka ma już aktywną rolę w tym pokoju. Wróć do właściwego ekranu."
};

export default function JoinPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [nickname, setNickname] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const invitedPin = new URLSearchParams(window.location.search).get("pin");
    if (invitedPin) {
      setPin(invitedPin.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 8));
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const normalizedPin = pin.trim().toUpperCase();
    const cleanNickname = nickname.trim();

    if (!/^[A-F0-9]{8}$/.test(normalizedPin)) {
      setError("PIN powinien zawierać 8 znaków: cyfry lub litery A–F.");
      return;
    }

    setPending(true);
    try {
      await ensureAnonymousSession();
      const result = await joinRoom(normalizedPin, cleanNickname);

      if (!result.ok) {
        setError(ERROR_MESSAGES[result.code] ?? "Nie udało się dołączyć do pokoju.");
        return;
      }

      sessionStorage.setItem(`zp-player-id:${result.room_id}`, result.player_id);
      sessionStorage.setItem(`zp-player-name:${result.room_id}`, result.nickname);
      router.push(`/player/${result.room_id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nie udało się połączyć z pokojem.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="join-page">
      <a className="brand" href="/">
        <span className="brand-mark">ZP</span>
        <span className="brand-copy">
          <strong>ZERO PRESJI</strong>
          <small>PLAYER ACCESS</small>
        </span>
      </a>

      <section className="join-card">
        <p className="eyebrow">DOŁĄCZ DO SHOW</p>
        <h1>Twoja ekipa<br /><em>już czeka.</em></h1>
        <p className="join-intro">Wpisz kod z ekranu telewizora i wybierz pseudonim, pod którym zagrasz.</p>

        <form className="join-form" onSubmit={handleSubmit}>
          <label htmlFor="room-pin">PIN pokoju</label>
          <input
            id="room-pin"
            className="pin-input"
            autoComplete="one-time-code"
            inputMode="text"
            maxLength={8}
            value={pin}
            onChange={(event) => setPin(event.target.value.toUpperCase().replace(/[^A-F0-9]/g, ""))}
            placeholder="A1B2C3D4"
            required
          />

          <label htmlFor="player-nickname">Twój pseudonim</label>
          <input
            id="player-nickname"
            autoComplete="nickname"
            minLength={2}
            maxLength={20}
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Jak mamy Cię wołać?"
            required
          />

          {error && <p className="join-error" role="alert">{error}</p>}

          <button className="button button-launch" type="submit" disabled={pending}>
            {pending ? "Dołączanie..." : "Dołącz do gry"} <span>→</span>
          </button>
        </form>

        <p className="join-footnote">Nie potrzebujesz konta. Twoja sesja gracza zostanie zapamiętana w tej przeglądarce.</p>
      </section>
      <p className="join-footer">ZERO PRESJI SHOW · HOME EDITION</p>
    </main>
  );
}
