# Research note: Bomba

**Stan:** rdzeń reguł i silnik rundy zaimplementowane; role oraz kilka szczegółów przebiegu nadal wymagają potwierdzenia  
**Catalog key:** `zero-presji-final-bomb`

## Kontekst źródłowy

Transkrypcje odcinków #4, #7, #13 i #15 potwierdzają wspólny rdzeń: każda drużyna gra parą, jedna osoba opisuje, druga zgaduje, a po odgadnięciu dwuczłonowego hasła bomba przechodzi do przeciwników. Opisujący może mówić, pokazywać i używać dźwięków, ale nie może wypowiedzieć żadnego z dwóch słów hasła. Drużyna trzymająca bombę w chwili wybuchu przegrywa.

Źródła: [odcinek #7](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/), [odcinek #4](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-giza-sliwa-termos-rewanz/), [odcinek #13](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-modzelewski-wrona-termos/), [odcinek #15](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-leja-chmiel-termos/).

W odcinkach występuje także handicap dla przegrywającej drużyny: musi odczekać określony czas przed sięgnięciem po kolejną kartę. W źródłach jest on liczony jako przewaga punktowa dzielona przez 2, z zaokrągleniem zależnym od odcinka. **Nie przenosimy tego wariantu do aplikacji**: użytkownik zatwierdził dla cyfrowej wersji osobny wzór całkowitego czasu bomby: 60 sekund + przewaga punktowa.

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
- Silnik przechowuje drużynę aktualnie trzymającą bombę, parę opisujący/zgadujący dla każdej drużyny oraz bieżące hasło.
- Hasło musi składać się z dokładnie dwóch słów. Osoba opisująca może mówić, pokazywać i używać dźwięków, ale nie może wypowiedzieć żadnego z dwóch słów hasła.
- Control Room pozwala wybrać po jednej parze dla każdej drużyny. **Założenie cyfrowe do potwierdzenia:** para pozostaje stała w trakcie finału; rotacja ról przy kolejnych przekazaniach nie jest jeszcze automatyczna.
- Potwierdzenie poprawnej odpowiedzi przekazuje bombę drugiej drużynie i wymaga podania kolejnego hasła.
- Błędna odpowiedź nie zmienia drużyny ani hasła.
- Po upływie czasu przegrywa drużyna trzymająca bombę; wygrywa druga.
- Wybór drużyny rozpoczynającej pozostaje jawnie przekazany prowadzącemu w prototypie; nie zakładamy jeszcze oryginalnego sposobu losowania.
- Aktywne hasło jest wysyłane prywatnie wyłącznie do opisującego aktualnej drużyny; zgadujący i Studio TV nie otrzymują hasła.
- Stan rundy, czas startowy, zmiany drużyny i zwycięzca są utrwalane po stronie serwera. Control Room pozwala uruchomić finał, oceniać odpowiedzi i podawać kolejne hasła; Studio TV pokazuje zegar i drużynę trzymającą bombę.
- Hasło pozostaje w prywatnym stanie prowadzącego i nie trafia do publicznego dziennika zdarzeń.
- Obecny interfejs to nadal prototyp prowadzącego: nie przydziela automatycznie opisującego/zgadującego na telefony. Nie oznacza to jeszcze gotowości do uruchomienia finału w produkcyjnej sesji.

## Otwarte szczegóły — nie zgadywać

1. Czy pary opisujący/zgadujący zmieniają się przy każdym przejęciu bomby, czy pozostają stałe na cały finał? Prototyp przyjmuje stałe pary.
2. Czy po błędnej odpowiedzi drużyna kontynuuje zgadywanie na tej samej karcie? Źródła sugerują kontynuację, ale nie opisują każdej sytuacji.
3. Czy zegar jest całkowicie ukryty dla wszystkich, czy Studio pokazuje ostrzeżenia/odliczanie?
4. Czy wynik finału rozstrzyga wyłącznie zwycięstwo/przegraną, czy przyznawane są też punkty do tabeli?

## Wskazówki implementacyjne

- Czas wylicza silnik na podstawie zamrożonego wyniku po poprzednich konkurencjach; docelowo źródłem czasu i stanu będzie serwer.
- Nie wolno resetować zegara podczas zmiany hasła ani przekazywania bomby.
- Nie wolno dopuścić do pominięcia hasła.
- Nie stosować walidacji zakazanych słów.
- Każde poprawne odgadnięcie i przekazanie bomby zapisuje się jako osobne zdarzenie.
- Do czasu zamknięcia otwartych pytań dotyczących ról i potwierdzenia pełnego przebiegu konkurencja pozostaje zablokowana przed uruchomieniem w produkcyjnej sesji.
