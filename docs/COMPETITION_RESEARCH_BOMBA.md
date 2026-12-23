# Research note: Bomba

**Stan:** reguły aplikacji częściowo zatwierdzone przez użytkownika; konkurencja finałowa  
**Catalog key:** `bomba`

## Kontekst źródłowy

Notatki z odcinków #7, #13 i #15 opisują Bombę jako finałową grę z przekazywaniem tykającej bomby między dwiema drużynami. Karta zawiera dwuwyrazowe hasło/wyrażenie, które trzeba opisać tak, aby partner je odgadł. Po poprawnym odgadnięciu bomba przechodzi do drugiej drużyny. Drużyna trzymająca bombę w chwili wybuchu przegrywa.

Transkrypcje różnych odcinków wskazują różne warianty handicapu. Poniżej zapisano wariant zatwierdzony dla tej aplikacji; nie należy mieszać go z innymi wersjami odcinkowymi.

## Reguły zatwierdzone przez użytkownika

- Bomba jest finałową konkurencją programu.
- Dwie drużyny przekazują sobie bombę po prawidłowym odgadnięciu hasła.
- Hasła podawane są jedno po drugim.
- Nie można pasować.
- Nie ma zakazanych słów.
- Czas bomby zależy od przewagi punktowej zdobytej w poprzednich konkurencjach.
- Zatwierdzony wzór: **czas = 60 sekund + przewaga punktowa**.
  - remis: 60 sekund;
  - przewaga 5 punktów: 65 sekund;
  - przewaga 10 punktów: 70 sekund.
- Minimalny czas wynosi 60 sekund.
- Drużyna, u której bomba wybuchnie, przegrywa.

## Otwarte szczegóły — nie zgadywać

1. Czy karta zawsze zawiera dwuwyrazowe wyrażenie, czy dopuszczalne są również inne hasła?
2. Kto dokładnie opisuje i kto zgaduje w danej turze? Czy role zmieniają się przy każdym przekazaniu bomby?
3. Czy po błędnej odpowiedzi drużyna kontynuuje zgadywanie, czy następuje inna konsekwencja?
4. Czy czas wyliczony na podstawie przewagi jest jednym całkowitym czasem od startu bomby, czy przewaga wpływa na osobny czas/zwłokę jednej z drużyn? Zatwierdzone przykłady 60/65/70 sekund traktujemy obecnie jako całkowity czas bomby.
5. Czy zegar jest całkowicie ukryty dla wszystkich, czy Studio pokazuje ostrzeżenia/odliczanie?
6. Czy wynik finału rozstrzyga wyłącznie zwycięstwo/przegraną, czy przyznawane są też punkty do tabeli?

## Wskazówki implementacyjne

- Czas wylicza serwer na podstawie zamrożonego wyniku po poprzednich konkurencjach.
- Nie wolno resetować zegara podczas zmiany hasła ani przekazywania bomby.
- Nie wolno dopuścić do pominięcia hasła.
- Nie stosować walidacji zakazanych słów.
- Każde poprawne odgadnięcie i przekazanie bomby zapisuje się jako osobne zdarzenie.
- Do czasu zamknięcia otwartych pytań konkurencja pozostaje zablokowana przed uruchomieniem w produkcyjnej sesji.
