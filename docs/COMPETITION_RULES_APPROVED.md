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
- Rola szpiega jest losowana ponownie na początku każdej rundy/tury; ta sama osoba może zostać wylosowana ponownie. Nie wymuszamy rotacji.
- Prowadzący/Mistrz Gry wybiera tajną lokalizację. Wszyscy poza szpiegiem otrzymują tę samą lokalizację; szpieg otrzymuje wyłącznie kartę z rolą „Szpieg”.
- Pytania dotyczą tajnej lokalizacji i zadaje je Mistrz Gry. Przykład: dla lokalizacji „więzienie” może zapytać „Czy w tym miejscu je się lody częściej czy rzadziej?”.
- Wszyscy gracze odpowiadają na pytania. Gracze znający lokalizację odpowiadają wiarygodnie, ale tak, aby nie zdradzić miejsca szpiegowi. Szpieg improwizuje, próbując dopasować odpowiedź do pozostałych.
- Odpowiedzi na pytania nie są oceniane jako obiektywnie poprawne lub błędne. Celem graczy znających lokalizację jest rozpoznanie szpiega na podstawie jego odpowiedzi.
- Celem szpiega jest odgadnięcie lokalizacji, zanim któryś z graczy wskaże go jako szpiega.
- Możliwość wskazania podejrzanego odblokowuje się po osiągnięciu skonfigurowanego progu tur pytań. Próg jest konfigurowalny, ale nie może być niższy niż 4. Po odblokowaniu wskazanie może nastąpić w dowolnym momencie.
- Szpieg może próbować odgadnąć lokalizację w dowolnym momencie rozgrywki, zanim zostanie zdemaskowany.
- Błędne odpowiedzi na pytania nie istnieją jako mechanika oceny.
- Jeśli drużyna wskaże niewłaściwą osobę jako szpiega, przegrywa cała drużyna, a wygrywa drużyna przeciwna. Rozdanie natychmiast się kończy, a następnie od początku losowane są nowe karty (nowa lokalizacja i ponowny los roli szpiega).
- Jeśli szpieg błędnie odgadnie lokalizację, przegrywa cała jego drużyna, a wygrywa drużyna przeciwna. Rozdanie kończy się, a następnie od początku losowane są nowe karty (nowa lokalizacja i ponowny los roli szpiega).
- Wynik Szpiega jest drużynowy: drużyny są punktowane jako całość, nie ma indywidualnych zwycięstw ani porażek w tej mechanice.
- Za każde wygrane rozdanie zwycięska drużyna otrzymuje **5 punktów**. Przegrana drużyna nie otrzymuje punktów za to rozdanie.
- **Przebieg cyfrowy:** prowadzący rejestruje pytania i odpowiedzi. Każda próba rozstrzygająca jest wykonywana przez osobną akcję serwerową, która atomowo kończy rozdanie i nalicza punkty.
- Próg wskazania szpiega ustawia prowadzący przed rozdaniem; minimum to 4 pytania. Szpieg może zgadywać lokalizację w dowolnym momencie.
- Błędne wskazanie szpiega kończy rozdanie porażką drużyny wskazującej; błędne odgadnięcie lokalizacji kończy rozdanie porażką drużyny szpiega. W obu przypadkach przeciwna drużyna otrzymuje 5 punktów.
- Prawidłowe wskazanie szpiega lub prawidłowe odgadnięcie lokalizacji kończy rozdanie zwycięstwem drużyny wykonującej próbę; zwycięska drużyna otrzymuje 5 punktów.
- Studio pokazuje publiczny przebieg, ale nie ujawnia tajnej lokalizacji ani roli przed rozstrzygnięciem. Po zakończeniu pokazuje szpiega, lokalizację i zwycięską drużynę.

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
- Niepotwierdzone pozostają: dokładny sposób rozdzielania ról opisującego/zgadującego, zachowanie po błędnej odpowiedzi w oryginalnym formacie, widoczność odliczania oraz punktacja finałowa.
- **Stan implementacji:** silnik prototypowy obsługuje ciągły zegar, przekazanie bomby po poprawnej odpowiedzi, kolejne hasło, brak zmiany po błędnej odpowiedzi i wyłonienie przegranego po wybuchu. Nie jest to jeszcze kompletna, serwerowo utrwalana konkurencja.

## Gra na P

- Jedna osoba podpowiada, pozostali członkowie jej drużyny zgadują.
- Każdy gracz z drużyny otrzymuje własną pełną minutę jako osoba podpowiadająca.
- Podpowiedzi mogą składać się wyłącznie ze słów zaczynających się na literę P.
- Jeśli podpowiadający użyje słowa, które nie zaczyna się na P, aktualne hasło przepada i jest zastępowane nowym.
- Za samo złamanie ograniczenia P nie nalicza się kary punktowej.

## Rewolwer

- W każdej drużynie jest jedna osoba naprowadzająca; reszta drużyny zgaduje.
- Obie drużyny otrzymują to samo hasło.
- Drużyny udzielają prób naprzemiennie. Podpowiadający podaje nowe, jednowyrazowe skojarzenie, które ma pomóc własnej drużynie i jednocześnie zmylić przeciwników.
- Nie ma limitu czasu; gra trwa, aż jedna z drużyn odgadnie hasło.
- Po odgadnięciu losowane są nowe hasło i osoby naprowadzające do kolejnej rundy.
- Hasło jest pojedynczym słowem; nie wolno podać samego hasła ani jego formy pochodnej/odmienionej (np. „piaskowy” przy haśle „piasek”). Podobieństwo przypadkowe, np. „kot” w „kotlet”, samo w sobie nie jest zakazane.
- Nie ustalono jeszcze wartości punktowej za wygraną rundę; aplikacja nie przyznaje automatycznie punktów za Rewolwer, dopóki punktacja nie zostanie zatwierdzona.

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

- W turze aktywnej drużyny biorą udział dokładnie dwie osoby: jedna zgaduje, druga przekazuje hasło ruchem ust.
- Osoba zgadująca ma założone słuchawki z muzyką/głośnym dźwiękiem, tak aby nie słyszała wypowiadanych słów.
- Druga osoba z tej samej drużyny stoi naprzeciwko i „mówi” hasło wyłącznie ruchem ust; nie wydaje głosu i nie używa gestów ani mowy ciała.
- Hasłem jest zazwyczaj zdanie.
- Tura trwa 60 sekund.
- Osoba w słuchawkach odczytuje z ruchu ust jak najwięcej słów i wypowiada swoje próby na głos.
- Każde poprawnie odgadnięte słowo jest warte 1 punkt; słowa mogą być odgadywane w dowolnej kolejności.
- Po zakończeniu tury następuje analogiczna tura drugiej drużyny z nową parą uczestników i nowym hasłem.
- Dobór uczestników jest losowy; w kolejnych turach należy unikać niepotrzebnego powtarzania tej samej pary, o ile skład drużyny na to pozwala.
- Aplikacja może opcjonalnie odtwarzać muzykę na telefonie osoby zgadującej, aby zapewnić tryb słuchawek bez dodatkowego sprzętu; uczestnicy mogą też użyć własnych słuchawek i źródła dźwięku.

## Zasady ogólne produktu

- Zachowujemy format prawdziwego Zero Presji Show; nie dodajemy generycznych minigier.
- TV jest ekranem Studio, telefony są kontrolerami graczy, a Control Room służy prowadzącemu.
- Prowadzącym może być człowiek albo Pan Presja; tryb cyfrowego prowadzącego nie wymaga dodatkowego uczestnika.
- Liczba graczy jest konfigurowalna; podział i role dostosowujemy tylko tam, gdzie pozwalają na to zasady danej konkurencji.
- Przed sesją wybiera się konkurencje, które mają być rozegrane.
- Reguły, punktacja, kolejność i zegary należą do silnika gry, nie do osobowości Pana Presji.
- Każde uproszczenie cyfrowe musi być jawnie oznaczone jako uproszczenie, a nie przedstawiane jako oryginalna reguła.
