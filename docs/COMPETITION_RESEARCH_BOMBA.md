# Research note: Bomba

**Stan:** zasady cyfrowej wersji zatwierdzone; implementacja serwerowa w toku, wymaga końcowego CI i testu wielourządzeniowego  
**Catalog key:** `zero-presji-final-bomb`

## Kontekst źródłowy

Transkrypcje odcinków #4, #7, #13 i #15 pokazują źródłowy wariant, w którym drużyna gra parą: jedna osoba opisuje, druga zgaduje; w nagraniach opisujący może także pokazywać i używać dźwięków. W cyfrowej wersji Zero Presji Show użytkownik zatwierdził adaptację: jeden zawodnik opisuje wyłącznie słowami, a reszta jego drużyny zgaduje; nie wolno gestykulować ani pokazywać. Wspólny rdzeń to przekazywanie bomby po odgadnięciu hasła i przegrana drużyny trzymającej bombę w chwili wybuchu.

Źródła: [odcinek #7](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-piasecka-domagala-termos/), [odcinek #4](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-giza-sliwa-termos-rewanz/), [odcinek #13](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-modzelewski-wrona-termos/), [odcinek #15](https://sozai.app/transcript/zero-presji-show-rucinski-sikora-leja-chmiel-termos/).

W odcinkach występuje także handicap dla przegrywającej drużyny: musi odczekać określony czas przed sięgnięciem po kolejną kartę. W źródłach handicap może być liczony jako część przewagi punktowej. **Nie przenosimy tego wariantu do aplikacji**: użytkownik zatwierdził dwa niezależne zegary, z których każdy wynosi 60 sekund + własny wynik punktowy danej drużyny.

Transkrypcje różnych odcinków wskazują różne warianty handicapu. Poniżej zapisano wariant cyfrowy zatwierdzony przez użytkownika; nie należy mieszać go z wersjami odcinkowymi.

## Reguły zatwierdzone przez użytkownika

- Bomba jest finałem całego show, nie konkurencją przyznającą dodatkowe punkty.
- Każda drużyna ma niezależny zegar: 60 sekund + własny wynik punktowy z wcześniejszych konkurencji. Minimum 60 sekund. Wynik jest zamrażany na starcie.
- Zaczyna drużyna z większą pulą czasu; przy remisie aplikacja losuje rozpoczynającą drużynę.
- Bombę trzyma jedna drużyna. Jeden zawodnik opisuje, a pozostali członkowie tej samej drużyny zgadują.
- Po prawidłowej odpowiedzi bomba przechodzi do drugiej drużyny. Zegar pierwszej zatrzymuje się, a drugiej zaczyna odliczać zachowaną pulę.
- Pierwszy opisujący wybrany dla drużyny rozpoczyna jej pierwszą turę; przy kolejnych turach tej drużyny opisujący zmienia się cyklicznie według kolejki.
- Hasła są dwuwyrazowe i losowane automatycznie po każdym trafieniu; w jednej rozgrywce nie mogą się powtarzać.
- Opisujący może mówić, ale nie może użyć słów z hasła ani ich form odmienionych/pochodnych. Nie wolno gestykulować ani pokazywać.
- Nie można pasować. Gdy hasło nie zostanie odgadnięte, czas aktywnej drużyny nadal biegnie.
- Oba zegary są widoczne na Studio TV.
- Drużyna, której zegar wyczerpie się jako pierwszy, przegrywa finał i całe show; aplikacja oznacza pokój jako zakończony.

**Jawne cyfrowe decyzje:** losowanie drużyny startującej przy remisie; wbudowana pula losowych haseł; kolejność opisujących oparta na kolejności dołączenia graczy do pokoju. Dalsze źródłowe potwierdzenie zachowania po nieodgadnięciu hasła pozostaje otwarte.

## Stan implementacji

Wdrożenie jest w toku. W repozytorium istnieje serwerowa tabela rund Bomba i prywatne dostarczanie hasła do opisującego. Nowa migracja 20261225000200_bomba_team_clocks_and_rotation.sql dodaje niezależne zegary, zatrzymywanie i wznawianie zegara właściwej drużyny, losowanie bez powtórek w ramach finału oraz rotację opisującego po przekazaniu bomby. Control Room przygotowuje hasła z wbudowanej puli, a Studio pokazuje oba zegary.

Nie uznawać finału za gotowy do produkcyjnego uruchomienia, dopóki CI nie potwierdzi migracji, testów silnika, izolacji hasła i pełnego przebiegu na ekranach.

## Wskazówki implementacyjne

- Czas obu drużyn wylicza serwer na podstawie zamrożonych wyników po poprzednich konkurencjach. Zegar nieaktywnej drużyny stoi; po przekazaniu bomby uruchamia się jej zachowany czas.
- Nie resetować żadnego zegara podczas zmiany hasła ani przekazywania bomby.
- Nie wolno dopuścić do pominięcia hasła.
- Nie stosować walidacji zakazanych słów.
- Każde poprawne odgadnięcie i przekazanie bomby zapisuje się jako osobne zdarzenie.
- Do czasu potwierdzenia najnowszego CI i pełnego testu wielourządzeniowego konkurencja pozostaje zablokowana przed uruchomieniem w produkcyjnej sesji.
