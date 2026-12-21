# Katalog konkurencji — Zero Presji Show

**Stan:** inwentaryzacja wstępna, 21 grudnia 2026  
**Cel:** zebrać wszystkie powtarzające się i jednorazowe gry z odcinków, zanim zaczniemy implementować ich reguły.

> Ważne: nazwa konkurencji lub rozdział w opisie filmu nie wystarczają do ustalenia zasad. Pozycje poniżej są kandydatami do researchu, a nie gotowymi specyfikacjami. Nie wolno ich odblokowywać w aplikacji, dopóki przebieg, punktacja, role i wyjątki nie zostaną sprawdzone na nagraniu.

## Kandydaci do rozpracowania

| Konkurencja | Dowód występowania | Status researchu |
|---|---|---|
| **Szpieg** | S5E8, S5E14; S4/S3 transcripts | Partially understood — [research note](COMPETITION_RESEARCH_SZPIEG.md) |
| **Gra na P** | S4E12, S4E14, S5E14 | Partially understood — [research note](COMPETITION_RESEARCH_GRA_NA_P.md) |
| **Bomba / Tykająca Bomba** | S4E12, S4E14, S5E8; S5E6; S3E3; S5E13 | Finale only — research/implementation postponed; [research note](COMPETITION_RESEARCH_BOMBA.md) |
| **9,5 sekundy** | S5E8, S5E6 | Partially understood — [research note](COMPETITION_RESEARCH_9_5_SEKUNDY.md) |
| **Rewolwer** | S5E14; S4E12; S5E7, S5E11, S5E13 | Partially understood — one clue-giver, rest guess together; no timer; new word and clue-givers each round; details in [research note](COMPETITION_RESEARCH_REWOLWER.md) |
| **Cicho tam! / Quiet there!** | S5E14, #15, #16 | Researching — [research note](COMPETITION_RESEARCH_CICHO_TAM.md) |
| **Strzał w oponę / Tire Shot** | S5E8 | Potwierdzić nazwę i zasady |
| **Usta Usta** | S4E6, S4E12, S4E14 | Partially understood — [research note](COMPETITION_RESEARCH_USTA_USTA.md); cisza, słuchawki z muzyką, czytanie z ruchu ust, bez gestów; 1 pkt za każde odgadnięte słowo zdania; kolejność dowolna |
| **Gra Nerda / Zegar Nerda** | S4E10, S4E14; S5E15; #7 | Partially understood — [research note](COMPETITION_RESEARCH_ZEGAR_NERDA.md); wygląda na dwa różne formaty |
| **Dylematy** | S4E15 | Do rozpracowania |
| **Ankietowani** | S4E12 Rewanż; S4E15 ma segment Small Talk dla par i singli — nie utożsamiać automatycznie | Do rozpracowania |
| **Small Talk (dla par / singli)** | S4E15 | Ustalić, czy to konkurencja punktowana, segment rozmowy czy osobny format |

## Źródła odcinków do sprawdzenia

1. [S5E14 — Beat Us!](https://www.youtube.com/watch?v=0OHs5POvCy0) — rozdziały wymieniają: Szpieg, Cicho tam!, Rewolwer i Gra na P.
2. [S5E8 — Szumowski, Przybysz](https://www.youtube.com/watch?v=svgvvdIixTs) — rozdziały wymieniają: Merlin, Monro, 9,5 sekundy, Szpieg, Strzał w oponę i Bomba.
3. [S5E6 — Lotek, Gosiak](https://www.youtube.com/watch?v=MNVVf1rEKbI) — rozdziały wymieniają: Merlin, Monro, Szpieg, 9,5 sekundy i Bomba.
4. [S4E14 — Rutek, Woronowicz](https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-s4e14-rucinski-sikora-rutek-woronowicz-termos) — opis wymienia: Gra na P, Gra Nerda, Usta Usta, Szpieg i Bomba.
5. [S4E12 — Kot, Meyer (Rewanż)](https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-s4e12-rucinski-sikora-kot-meyer-termos-rewanz) — opis wymienia: Gra na P, Szpieg, Usta Usta, Rewolwer i Bomba.
6. [S4E15 — Termos i widownia](https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-s4e15-rucinski-sikora-termos-widownia) — opis wymienia: Dylematy, Small Talk dla par i singli, Gra na P, Szpieg, Marylin Monroe i Bomba.
7. [S3E1 — Walaszczyk, Chałupka](https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-1-rucinski-sikora-walaszczyk-chalupka-termos) — opis wspomina gry słowne i finałową Bombę; wymaga sprawdzenia konkretnych nazw na nagraniu.
8. [S3E3 — Giza, Śliwa](https://standup.pl/komicy/kanal-komediowy/video/zero-presji-show-3-rucinski-sikora-giza-sliwa-termos) — opis wspomina kalambury i Bombę; nazwy oraz zasady do sprawdzenia.

Ogólny opis formatu i przykładowych konkurencji: [Zero Presji Show — standup.pl](https://standup.pl/komicy/zero-presji-show). Strona wymienia między innymi Szpiega, grę na P i Bombę, a Szpiega opisuje jako próbę odgadnięcia miejsca znanego pozostałym graczom.

## Kolejność researchu

Proponowana kolejność nie oznacza priorytetu produktowego — wynika z tego, że gry pojawiają się w wielu odcinkach i warto najpierw ustalić ich powtarzalne warianty:

1. **Szpieg** — występuje wielokrotnie; sprawdzić role, tajną informację, kolejność pytań/odpowiedzi, warunek zwycięstwa i punktację.
2. **Gra na P** — występuje wielokrotnie; sprawdzić ograniczenie językowe, sposób zadawania haseł i punktację.
3. **9,5 sekundy** — powtarza się w sezonie 5; sprawdzić dokładny limit, zadania i sposób zaliczania.
4. **Usta Usta**, **Rewolwer**, **Gra Nerda / Zegar Nerda**, **Dylematy**, **Ankietowani**, **Cicho tam!**, **Strzał w oponę**.
5. **Bomba / Tykająca Bomba — na sam koniec**; wrócić do researchu i implementacji jako finałowej gry.

## Szablon zatwierdzenia każdej gry

Każda gra musi mieć osobną kartę researchu z odpowiedziami na poniższe pytania:

- Jaki jest cel gry i warunek zwycięstwa?
- Ilu graczy potrzeba minimum i ile osób bierze udział jednocześnie?
- Jak dzielone są drużyny i role? Czy role rotują?
- Jaki jest dokładny przebieg tury i rundy?
- Jak działa zegar? Czy można pauzować?
- Za co i ile przyznaje się punktów? Czy występują kary?
- Co kończy turę, rundę i całą konkurencję?
- Jak rozstrzyga się spory, remisy i sytuacje niejednoznaczne?
- Jakie elementy muszą pozostać tajne przed innymi graczami i ekranem TV?
- Co w adaptacji cyfrowej jest wiernym odwzorowaniem, a co świadomym uproszczeniem?

**Statusy:** `candidate` → `researching` → `partially-understood` → `verified` → `implemented` → `playtested`.

Notatki badawcze istnieją dla [Merlin, Monro](COMPETITION_RESEARCH.md), [Szpiega](COMPETITION_RESEARCH_SZPIEG.md), [Bomby](COMPETITION_RESEARCH_BOMBA.md), [Gry na P](COMPETITION_RESEARCH_GRA_NA_P.md), [9,5 sekundy](COMPETITION_RESEARCH_9_5_SEKUNDY.md), [Rewolweru](COMPETITION_RESEARCH_REWOLWER.md) i [Gra Nerda / Zegar Nerda](COMPETITION_RESEARCH_ZEGAR_NERDA.md) i [Cicho tam!](COMPETITION_RESEARCH_CICHO_TAM.md) i [Usta Usta](COMPETITION_RESEARCH_USTA_USTA.md). Pozostałe pozycje są wyłącznie listą do sprawdzenia.
