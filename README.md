# Zero Presji Show

Cyfrowa wersja domówkowego show: telewizor jest ekranem programu, telefony uczestników są kontrolerami, a prowadzącym może być człowiek albo autorska postać Pan Presja.

## Status projektu

**Fundament lobby online jest zaimplementowany, a Szpieg ma już serwerowy przebieg rozstrzygania rund, a Bomba otrzymała nowy model dwóch niezależnych zegarów i rotacji opisujących (wdrożenie wymaga potwierdzenia CI).** Aplikacja zawiera konfigurację pokoju, PIN/QR, ekran prowadzącego, Studio TV, ekran gracza, synchronizację publicznego rosteru przez Supabase Realtime, odseparowany prywatny stan graczy oraz drużynowe rozliczanie Szpiega (+5 pkt za wygrane rozdanie).

Projekt nie jest jeszcze podłączony do produkcyjnego projektu Supabase. Aby uruchomić wielourządzeniową rozgrywkę, trzeba skonfigurować Supabase i zastosować wszystkie migracje z katalogu `supabase/migrations`, zgodnie z [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).

Każda konkurencja jest implementowana dopiero po potwierdzeniu jej zasad. Nie wolno wyprowadzać reguł z samych nazw gier.

## Stack

- Next.js 16 (App Router)
- React 19
- TypeScript
- Supabase Auth (anonymous sign-in), Postgres, RLS i Realtime
- `@supabase/ssr` do obsługi sesji przeglądarki
- `qrcode.react` do kodów QR

## Uruchomienie lokalne

Wymagany Node.js: 20.9 lub nowszy.

```bash
npm install
cp .env.example .env.local
# Uzupełnij Supabase oraz serwerowy OPENAI_API_KEY w .env.local
npm run dev
```

Otwórz http://localhost:3000.

Bez konfiguracji Supabase strona główna działa w trybie lokalnego podglądu. Po skonfigurowaniu Supabase można utworzyć rzeczywisty pokój.

## Pierwszy przepływ online

1. Strona `/` tworzy pokój i przekierowuje prowadzącego do `/control-room/[roomId]`.
2. Control Room pokazuje PIN, QR i link do dołączenia.
3. Uczestnicy skanują QR lub wchodzą na `/join`, wpisują pseudonim i dołączają z telefonu.
4. Prowadzący ręcznie przydziela graczy do drużyn albo losuje zrównoważone składy; może też usunąć uczestnika, a gracz może sam opuścić pokój.
5. Studio TV otwierane jest osobnym linkiem dostępowym; ma dostęp do publicznego stanu, ale nie do prywatnych haseł i ról.
6. Gracz trafia na `/player/[roomId]` i widzi wyłącznie swój prywatny stan.
7. Control Room pozwala prowadzącemu poprawiać wynik z podaniem powodu i cofać błędne korekty; Studio TV i telefony widzą tablicę na żywo.
8. Gdy w bazie będzie dostępna zweryfikowana konkurencja, Control Room steruje jej przebiegiem. TV i telefony pokazują aktywną turę i wspólny zegar synchronizowany z PostgreSQL.
9. Control Room generuje przez OpenAI nową kartę Merlin, Monro przy każdym kliknięciu. Drużyna dostaje minutową turę z opisującym i zgadującym, a prowadzący rozlicza poprawną odpowiedź, tabu lub pas. Odpowiedź i trzy tabu pozostają prywatne dla opisującego; punktacja jest robocza do potwierdzenia na nagraniach.

Szczegóły konfiguracji i ograniczenia są opisane w [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).

## Struktura

```text
src/
  app/
    control-room/[roomId]/  # Panel prowadzącego
    join/                   # Dołączanie przez PIN
    player/[roomId]/        # Prywatny ekran gracza
    studio/[roomId]/        # Ekran TV
  lib/
    content/                # Katalog konkurencji i bramka weryfikacji zasad
    domain/                 # Modele domenowe lobby i pokoju
    game-engine/            # Stan konkurencji, zegar, kolejka tur i przejścia stanu
    supabase/               # Klient, auth, RPC i realtime
supabase/
  migrations/               # Lobby, scoreboard, uczestnicy, event journal, engine, RLS i RPC
  tests/                    # Testy migracji i izolacji danych
docs/
  PRODUCT_SPEC.md
  GAME_ENGINE.md
  COMPETITION_RESEARCH.md
  SUPABASE_SETUP.md
```

## Zasady architektoniczne

1. Liczba graczy jest konfigurowalna (2–32); preset 8 osób nie jest limitem.
2. Widoki Studio, Player i Control Room mają różne uprawnienia i zakres widocznych danych.
3. Prywatne role i hasła nie mogą być publikowane w stanie widocznym dla wszystkich.
4. Reguły konkurencji, kolejność i punktacja należą do silnika gry, a nie do Pana Presji.
5. Zmiany stanu powinny być zapisywane jako zdarzenia i umożliwiać korektę przez prowadzącego.
6. Utrata połączenia jednego telefonu nie może przerywać całej sesji.
7. Każda konkurencja musi mieć zweryfikowaną definicję zasad i jawnie oznaczone cyfrowe uproszczenia.

## CI / jakość

GitHub Actions sprawdza:
- kontrolę TypeScript;
- build produkcyjny Next.js;
- testy jednostkowe neutralnego silnika konkurencji;
- zastosowanie jedenastu migracji do czystego PostgreSQL 17;
- serwerowy cykl run start/turn/pause/resume/complete na syntetycznej definicji testowej;
- obliczanie widocznego czasu z zapisanego znacznika startu i zachowanego czasu pauzy;
- tworzenie pokoju, dołączanie uczestników, losowanie drużyn i zmianę konfiguracji;
- możliwość ponownego połączenia gracza, usunięcia go przez prowadzącego i dobrowolnego wyjścia; jeśli gracz odejdzie w trakcie konkurencji, baza naprawia kolejkę tur;
- korekty wyniku, cofanie korekt i odczyt tablicy przez TV;
- dziennik dołączeń, przydziałów drużyn oraz zmian konfiguracji/statusu;
- neutralny model silnika oraz serwerowe przechowywanie zweryfikowanych przebiegów konkurencji; prowadzący ma sterowanie przebiegiem, a TV i telefony widzą wspólny zegar (brak dopuszczonych realnych gier);
- separację danych prywatnych gracza od publicznego ekranu TV;
- generowanie kart Merlin, Monro przez AI, trwałe wykrywanie powtórek po nazwie/aliasach i prywatną dostawę karty tylko na ekran opisującego;
- serwerowy cykl tury Merlin, publiczne role i timer na TV/telefonach oraz atomiczne zapisy wyników (punktacja robocza);
- prywatność definicji konkurencji i host-only RPC zwracające wyłącznie włączone, zweryfikowane wpisy;
- generowanie kart Merlin, Monro przez OpenAI, prywatne dostarczanie i trwałe blokowanie powtórek po nazwie oraz aliasach;
- walidację kart AI, ochronę przed powtórkami i limity kosztowe po stronie bazy.

[Historia testów CI](https://github.com/najder9/zero-presji-show/actions).

## Ważne ograniczenia bieżącego etapu

- Nie ma jeszcze produkcyjnego projektu Supabase ani wdrożenia aplikacji.
- Do startu online wymagane jest ręczne skonfigurowanie Supabase i zastosowanie migracji.
- Brakuje pełnego odzyskiwania sesji po wyczyszczeniu danych przeglądarki oraz limitowania prób PIN po IP.
- Merlin, Monro ma prototypowy przebieg tury i punktację +1 za poprawną odpowiedź / −1 za tabu lub pas; szczegóły pozostają robocze i nie odblokowują konkurencji, dopóki nie zostaną potwierdzone na nagraniach.
- Szpieg ma wdrożone rozstrzygnięcia serwerowe i punktację drużynową; do uruchomienia online nadal wymagane jest skonfigurowanie Supabase i zastosowanie wszystkich migracji.
- Pan Presja nie ma jeszcze TTS ani komentarzy kontekstowych.

## Katalog i specyfikacja konkurencji

Aktywny katalog zawiera wyłącznie osiem zatwierdzonych pozycji: Merlin, Monro; Szpieg; Bomba (finał); Gra na P; Rewolwer; Cicho tam; Gra Nerda; Usta Usta. Small Talk, Dylematy i Familiada są wyłączone. Aktualny katalog i status specyfikacji: [Katalog konkurencji](docs/COMPETITION_CATALOG.md). Zasady potwierdzone przez właściciela projektu: [Zasady zatwierdzone](docs/COMPETITION_RULES_APPROVED.md). Szczegóły finałowej Bomby: [Research — Bomba](docs/COMPETITION_RESEARCH_BOMBA.md).

Katalog nie oznacza, że wszystkie konkurencje są już gotowe do uruchomienia. Nie wolno implementować ani odblokowywać gry na podstawie samej nazwy; każda wymaga kompletnej specyfikacji, potwierdzenia zasad i testów.

Nie commitujemy sekretów, service-role key, `OPENAI_API_KEY` ani pliku `.env.local`. Klucz AI musi być ustawiony wyłącznie w środowisku serwera.
