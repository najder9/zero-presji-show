# Research note: Bomba

**Stan:** rdzeń reguł i silnik rundy zaimplementowane; role oraz kilka szczegółów przebiegu nadal wymagają potwierdzenia  
**Catalog key:** `zero-presji-final-bomb`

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

## Zaimplementowany rdzeń silnika

- Wynik drużyn jest zamrażany przy uruchomieniu finału; czas całkowity wynosi 60 sekund + bezwzględna różnica punktów.
- Zegar uruchamia się raz i nie resetuje przy przekazywaniu bomby.
- Silnik przechowuje drużynę aktualnie trzymającą bombę oraz bieżące hasło.
- Potwierdzenie poprawnej odpowiedzi przekazuje bombę drugiej drużynie i wymaga podania kolejnego hasła.
- Błędna odpowiedź nie zmienia drużyny ani hasła.
- Po upływie czasu przegrywa drużyna trzymająca bombę; wygrywa druga.
- Wybór drużyny rozpoczynającej pozostaje jawnie przekazany prowadzącemu w prototypie; nie zakładamy jeszcze oryginalnego sposobu losowania.
- Stan rundy, czas startowy, zmiany drużyny i zwycięzca są utrwalane po stronie serwera. Control Room pozwala uruchomić finał, oceniać odpowiedzi i podawać kolejne hasła; Studio TV pokazuje zegar i drużynę trzymającą bombę.
- Hasło pozostaje w prywatnym stanie prowadzącego i nie trafia do publicznego dziennika zdarzeń.
- Obecny interfejs to nadal prototyp prowadzącego: nie przydziela automatycznie opisującego/zgadującego na telefony. Nie oznacza to jeszcze gotowości do uruchomienia finału w produkcyjnej sesji.

## Otwarte szczegóły — nie zgadywać

1. Czy karta zawsze zawiera dwuwyrazowe wyrażenie, czy dopuszczalne są również inne hasła?
2. Kto dokładnie opisuje i kto zgaduje w danej turze? Czy role zmieniają się przy każdym przekazaniu bomby?
3. Czy po błędnej odpowiedzi drużyna kontynuuje zgadywanie, czy następuje inna konsekwencja?
4. Czy czas wyliczony na podstawie przewagi jest jednym całkowitym czasem od startu bomby, czy przewaga wpływa na osobny czas/zwłokę jednej z drużyn? Zatwierdzone przykłady 60/65/70 sekund traktujemy obecnie jako całkowity czas bomby.
5. Czy zegar jest całkowicie ukryty dla wszystkich, czy Studio pokazuje ostrzeżenia/odliczanie?
6. Czy wynik finału rozstrzyga wyłącznie zwycięstwo/przegraną, czy przyznawane są też punkty do tabeli?

## Wskazówki implementacyjne

- Czas wylicza silnik na podstawie zamrożonego wyniku po poprzednich konkurencjach; docelowo źródłem czasu i stanu będzie serwer.
- Nie wolno resetować zegara podczas zmiany hasła ani przekazywania bomby.
- Nie wolno dopuścić do pominięcia hasła.
- Nie stosować walidacji zakazanych słów.
- Każde poprawne odgadnięcie i przekazanie bomby zapisuje się jako osobne zdarzenie.
- Do czasu zamknięcia otwartych pytań dotyczących ról i potwierdzenia pełnego przebiegu konkurencja pozostaje zablokowana przed uruchomieniem w produkcyjnej sesji.
