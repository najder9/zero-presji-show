# Zero Presji Show

Cyfrowa wersja domówkowego show, w której telewizor jest ekranem programu, telefony uczestników są kontrolerami, a prowadzącym może być człowiek albo autorska postać Pan Presja.

## Status

Projekt startuje od fundamentu technicznego i prototypu lobby. Obecny ekran lobby działa lokalnie w przeglądarce — **nie tworzy jeszcze prawdziwego pokoju, kodu QR ani synchronizacji między urządzeniami**.

Zasady konkurencji muszą zostać odtworzone z materiałów źródłowych przed ich implementacją. Nie wolno wyprowadzać reguł z samych nazw gier.

## Stack

- Next.js 16 (App Router)
- React 19
- TypeScript
- CSS bez dodatkowego frameworka na etapie pierwszego prototypu
- Supabase (planowane: baza sesji, prywatne dane graczy i realtime)

## Uruchomienie

Wymagany Node.js: 20.9 lub nowszy.

```bash
npm install
npm run dev
```

Otwórz http://localhost:3000.

## Struktura

```text
src/
  app/                 # Studio / aplikacja webowa
  lib/
    domain/            # Niezależna od UI logika domenowa
docs/
  PRODUCT_SPEC.md      # Założenia produktu i reguły bezpieczeństwa
```

## Zasady architektoniczne

1. Liczba graczy jest konfigurowalna. Preset 8 osób nie jest limitem.
2. Widoki Studio, Player i Control Room mają różne uprawnienia i zakres widocznych danych.
3. Prywatne role i hasła nie mogą być publikowane w stanie widocznym dla wszystkich.
4. Reguły konkurencji, kolejność i punktacja należą do silnika gry, a nie do Pana Presji.
5. Zmiany stanu powinny być zapisywane jako zdarzenia i umożliwiać korektę przez prowadzącego.
6. Utrata połączenia jednego telefonu nie może przerywać całej sesji.

## Kolejne kroki

- [ ] Dokończyć lokalne lobby i sprawdzić je na Macu.
- [ ] Dodać backend sesji, autoryzację ról i realtime.
- [ ] Zbudować osobne widoki Studio, Player i Control Room.
- [ ] Dodać silnik konkurencji z walidacją i historią zdarzeń.
- [ ] Implementować wyłącznie konkurencje z potwierdzonymi zasadami.
- [ ] Dodać Pana Presję: teksty, osobowości i później TTS.

Nie commitujemy sekretów, kluczy API ani pliku `.env`.
