# Zasady potwierdzone przez właściciela projektu

**Stan:** 23 grudnia 2026  
**Zakres:** reguły przekazane lub jednoznacznie zatwierdzone przez użytkownika. Nie są automatycznie równoznaczne z weryfikacją każdej wersji telewizyjnej na nagraniu.

## Oficjalny katalog aplikacji

1. Merlin, Monro
2. Szpieg
3. Bomba (finał)
4. Gra na P
5. Rewolwer
6. Cicho tam
7. Gra Nerda
8. Usta Usta

Poza katalogiem: Small Talk, Dylematy, Familiada. Nie traktować ich jako konkurencji w aplikacji.

## Merlin, Monro

- Jedna karta zawiera postać i zakazane słowa.
- Użycie jednego lub kilku zakazanych słów na tej samej karcie oznacza łącznie jedną karę: −1 pkt.
- Po rozliczeniu karty następuje zmiana karty.
- Karty rozgrywane są ciągiem przez 60 sekund; zegar nie zatrzymuje się między kartami.
- Liczba rund odpowiada liczbie osób w drużynie, tak aby każdy miał możliwość opisywania.
- Po zakończeniu tury następuje podsumowanie i przejście do kolejnej drużyny.

## Szpieg

- W każdej rundzie jest dokładnie jeden szpieg.
- Rola szpiega jest losowana ponownie na początku każdej rundy/tury.
- Ta sama osoba może zostać wylosowana ponownie; nie wymuszamy rotacji.
- Szpieg nie otrzymuje właściwego hasła/lokalizacji.
- Gdy hasło przepada, losowane jest nowe hasło.
- Pozostałe szczegóły punktacji i pełnego przebiegu wymagają dalszego domknięcia.

## Bomba

- Jest to finałowa konkurencja programu.
- Dwie drużyny przekazują sobie bombę po prawidłowym odgadnięciu hasła.
- Hasła są podawane jedno po drugim.
- Nie można pasować.
- Nie ma zakazanych słów.
- Czas bomby zależy od przewagi punktowej uzyskanej we wcześniejszych konkurencjach.
- Zatwierdzony wzór: **60 sekund + liczba punktów przewagi**. Przykładowo remis = 60 s, przewaga 5 pkt = 65 s, przewaga 10 pkt = 70 s.
- Minimalny czas wynosi 60 sekund.
- Drużyna, u której bomba wybuchnie, przegrywa.
- Przed implementacją trzeba jeszcze potwierdzić dokładny sposób rozdzielania ról opisującego/zgadującego i rozstrzygania błędnej odpowiedzi; nie dopowiadać tych reguł samodzielnie.

## Gra na P

- Jedna osoba podpowiada, pozostali członkowie jej drużyny zgadują.
- Każdy gracz z drużyny otrzymuje własną pełną minutę jako osoba podpowiadająca.
- Podpowiedzi mogą składać się wyłącznie ze słów zaczynających się na literę P.
- Jeśli podpowiadający użyje słowa, które nie zaczyna się na P, aktualne hasło przepada i jest zastępowane nowym.
- Za samo złamanie ograniczenia P nie nalicza się kary punktowej.

## Rewolwer

- Jedna osoba naprowadza, a pozostali zgadują.
- Nie ma limitu czasu.
- Gra trwa, aż jedna z drużyn odgadnie hasło.
- Następnie losowane są nowe hasło i osoby do kolejnej rundy.
- Hasło jest pojedynczym słowem; nie wolno podać samego hasła ani jego formy pochodnej/odmienionej (np. „piaskowy” przy haśle „piasek”). Podobieństwo przypadkowe, np. „kot” w „kotlet”, samo w sobie nie jest zakazane.
- Dokładny sposób naprzemiennego udzielania prób i punktacja wymagają jeszcze zebrania w jednym kontrakcie.

## Cicho tam

- Podpowiadający milczy.
- Może wyłącznie pokazywać/odgrywać hasło.
- Nie wolno rysować.
- Pozostałe szczegóły (limit czasu, rotacja, punktacja, typ haseł) pozostają do potwierdzenia.

## Gra Nerda — wariant B (zegary szachowe)

**Decyzja produktowa:** zachowujemy wariant B, czyli drużynową rozgrywkę na zegarach szachowych. W aplikacji nazwa pozostaje „Gra Nerda”.

- Każda drużyna otrzymuje własny zegar z pulą 20 sekund.
- Prowadzący zadaje pytanie otwarte z wieloma możliwymi, poprawnymi odpowiedziami.
- Drużyny odpowiadają naprzemiennie. Aktywna jest tylko drużyna, której zegar aktualnie odlicza czas.
- W ramach aktywnej drużyny odpowiedź może podać dowolny członek; nie wymuszamy kolejki osobowej. Drużyna może krótko naradzić się, ale jej zegar w tym czasie biegnie.
- W jednej turze drużyna podaje jedną odpowiedź. Po zaakceptowanej, poprawnej i wcześniej nieużytej odpowiedzi jej zegar zostaje zatrzymany, a aktywna staje się druga drużyna.
- Odpowiedź błędna lub powtórzona nie przekazuje kolejki; zegar aktywnej drużyny nadal biegnie, a drużyna może spróbować ponownie, jeśli ma jeszcze czas.
- Nie przyznaje się punktów za pojedyncze odpowiedzi. Celem jest utrzymanie własnego czasu i doprowadzenie do wyczerpania zegara przeciwnika.
- Drużyna, której zegar jako pierwszy spadnie do zera, przegrywa.
- Zegar jest wspólną, malejącą pulą na całą rozgrywkę, a nie resetowanym limitem na każdą odpowiedź.

**Jawne założenia cyfrowe do pierwszej wersji:** odpowiedzi ocenia prowadzący (człowiek lub Pan Presja) na podstawie przygotowanej listy akceptowanych odpowiedzi; powtórki są odrzucane. Jeśli w przyszłości uda się potwierdzić inne szczegóły oryginalnego formatu, należy je zmienić bez naruszania ogólnego silnika zegarów. Wariant indywidualnej eliminacji nie jest częścią tej wersji.

## Usta Usta

- Na każdą turę losowany jest nowy zestaw uczestników z aktywnej drużyny: jedna osoba pokazuje hasło oraz dwie osoby zgadują.
- Zgadujący są losowani; nie wybiera ich prowadzący ani drużyna.
- Obaj zgadujący odczytują to samo hasło w tej samej 60-sekundowej turze.
- Osoba pokazująca jest całkowicie cicho.
- Hasło/zdanie przekazuje wyłącznie ruchem ust; bez gestów i mowy ciała.
- Hasłem jest zazwyczaj zdanie.
- Czas wynosi 60 sekund.
- Każde poprawnie odgadnięte słowo jest warte 1 punkt.
- Słowa mogą być odgadywane w dowolnej kolejności.
- Po upływie czasu każdy z dwóch zgadujących osobno podaje słowa, które udało mu się odczytać; przyznaje się po 1 pkt za każde poprawne słowo, bez podwójnego punktowania tego samego słowa w obrębie tury.
- Po turze następuje kolejna drużyna.

## Zasady ogólne produktu

- Zachowujemy format prawdziwego Zero Presji Show; nie dodajemy generycznych minigier.
- TV jest ekranem Studio, telefony są kontrolerami graczy, a Control Room służy prowadzącemu.
- Prowadzącym może być człowiek albo Pan Presja; tryb cyfrowego prowadzącego nie wymaga dodatkowego uczestnika.
- Liczba graczy jest konfigurowalna; podział i role dostosowujemy tylko tam, gdzie pozwalają na to zasady danej konkurencji.
- Przed sesją wybiera się konkurencje, które mają być rozegrane.
- Reguły, punktacja, kolejność i zegary należą do silnika gry, nie do osobowości Pana Presji.
- Każde uproszczenie cyfrowe musi być jawnie oznaczone jako uproszczenie, a nie przedstawiane jako oryginalna reguła.
