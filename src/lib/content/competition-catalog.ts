export type CompetitionResearchStatus =
  | "partially-understood"
  | "needs-research"
  | "verified";

export type CompetitionCatalogItem = {
  key: string;
  title: string;
  researchStatus: CompetitionResearchStatus;
  summary: string;
  knownMechanics: readonly string[];
  openQuestions: readonly string[];
  rulesVersion: string | null;
  implementationKey: string | null;
  aliases?: readonly string[];
  verificationReference: string | null;
  verifiedAt: string | null;
};

export const competitionCatalog: readonly CompetitionCatalogItem[] = [
  {
    key: "merlin-monroe",
    title: "Merlin, Monro",
    aliases: ["Merlin Monroe", "Marilyn Monroe"],
    researchStatus: "partially-understood",
    summary: "Drużynowe odgadywanie postaci z kart zawierających zakazane słowa.",
    knownMechanics: [
      "Jedna karta jest rozliczana jako całość: użycie jednego lub kilku zakazanych słów oznacza łącznie -1 pkt.",
      "Po naruszeniu zakazu karta jest zmieniana.",
      "Karty rozgrywane są ciągiem przez 60 sekund.",
      "Liczba tur opisujących odpowiada liczbie osób w drużynie."
    ],
    openQuestions: [
      "Potwierdzić komplet punktacji, w tym pas i poprawną odpowiedź.",
      "Domknąć kolejność ról oraz dokładny przebieg między drużynami.",
      "Potwierdzić zasady odpowiedzi częściowych i wariantów nazw."
    ],
    rulesVersion: null,
    implementationKey: "merlin-monro-v1",
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "szpieg",
    title: "Szpieg",
    researchStatus: "partially-understood",
    summary: "Jedna osoba jest losowanym szpiegiem, który nie zna wspólnego miejsca pozostałych graczy.",
    knownMechanics: [
      "W każdej rundzie jest dokładnie jeden szpieg.",
      "Rola jest losowana ponownie; ta sama osoba może zostać wybrana kolejny raz.",
      "Szpieg nie otrzymuje właściwego hasła/lokalizacji.",
      "Gdy hasło przepada, losowane jest nowe."
    ],
    openQuestions: [
      "Dokładna kolejność pytań i odpowiedzi.",
      "Warunki zwycięstwa, ujawnienia szpiega i punktacja.",
      "Limity czasu, pytań i prób."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "zero-presji-final-bomb",
    title: "Bomba (finał)",
    researchStatus: "partially-understood",
    summary: "Finałowa konkurencja z przekazywaną bombą; wybuch oznacza porażkę drużyny, która ją trzyma.",
    knownMechanics: [
      "Po poprawnym odgadnięciu hasła bomba przechodzi do drugiej drużyny.",
      "Hasła podawane są jedno po drugim; nie można pasować.",
      "Nie ma zakazanych słów.",
      "Czas wynosi 60 sekund plus liczba punktów przewagi; remis oznacza 60 sekund.",
      "Silnik prototypowy: jeden ciągły zegar, poprawna odpowiedź przekazuje bombę i ładuje kolejne hasło.",
      "Błędna odpowiedź w prototypie nie zmienia drużyny ani hasła; wybuch przegrywa drużyna trzymająca bombę."
    ],
    openQuestions: [
      "Dokładny podział ról opisującego i zgadującego.",
      "Potwierdzić źródłowo konsekwencję błędnej odpowiedzi.",
      "Czy i jak przyznawane są punkty w finale.",
      "Widoczność odliczania i sposób wyboru drużyny rozpoczynającej."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "gra-na-p",
    title: "Gra na P",
    researchStatus: "partially-understood",
    summary: "Jedna osoba podpowiada drużynie, używając wyłącznie słów zaczynających się na P.",
    knownMechanics: [
      "Każdy gracz otrzymuje własną pełną minutę jako podpowiadający.",
      "Słowo nie zaczynające się na P powoduje utratę aktualnego hasła i losowanie nowego.",
      "Za samo złamanie ograniczenia P nie ma dodatkowej kary punktowej."
    ],
    openQuestions: [
      "Czy podpowiedź może być zdaniem lub wieloma słowami.",
      "Zasady odmian, gestów, dźwięków i powtórzeń.",
      "Punktacja oraz sposób zatwierdzania odpowiedzi."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "rewolwer",
    title: "Rewolwer",
    researchStatus: "partially-understood",
    summary: "Drużyny naprowadzają się naprzemiennie jednowyrazowymi skojarzeniami do wspólnego hasła.",
    knownMechanics: [
      "Jedna osoba naprowadza, pozostali zgadują.",
      "Obie drużyny otrzymują to samo jednowyrazowe hasło.",
      "Drużyny próbują naprzemiennie; nie ma limitu czasu.",
      "Po odgadnięciu losowane są nowe hasło i osoby do kolejnej rundy.",
      "Nie wolno użyć hasła ani jego formy pochodnej/odmienionej."
    ],
    openQuestions: [
      "Dokładna procedura naprzemiennych prób.",
      "Konsekwencje nielegalnej lub powtórzonej podpowiedzi.",
      "Punktacja i liczba rund."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "ciche-tam",
    title: "Cicho tam",
    researchStatus: "partially-understood",
    summary: "Hasło jest przekazywane wyłącznie przez pokazywanie; osoba pokazująca milczy.",
    knownMechanics: [
      "Osoba podpowiadająca nie mówi.",
      "Dozwolone jest wyłącznie pokazywanie/odgrywanie.",
      "Rysowanie jest zabronione."
    ],
    openQuestions: [
      "Czy dozwolone są dźwięki niewerbalne.",
      "Limit czasu, rotacja osób i typ haseł.",
      "Punktacja oraz zasady zmiany hasła."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "gra-nerda",
    title: "Gra Nerda",
    researchStatus: "partially-understood",
    summary: "Wariant B: drużynowa rozgrywka na dwóch malejących zegarach szachowych.",
    knownMechanics: [
      "Każda drużyna zaczyna z pulą 20 sekund.",
      "Prowadzący zadaje pytanie z wieloma możliwymi poprawnymi odpowiedziami.",
      "Drużyny odpowiadają naprzemiennie; dowolny członek aktywnej drużyny może odpowiedzieć.",
      "Poprawna, unikalna odpowiedź zatrzymuje zegar tej drużyny i przekazuje kolejkę.",
      "Błędna lub powtórzona odpowiedź nie przekazuje kolejki; zegar nadal biegnie.",
      "Drużyna, której zegar pierwszy spadnie do zera, przegrywa."
    ],
    openQuestions: [
      "Potwierdzić źródłowo ocenę odpowiedzi i rolę prowadzącego.",
      "Ustalić liczbę pytań/kategorii i warunki zakończenia poza wyczerpaniem zegara."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "usta-usta",
    title: "Usta Usta",
    researchStatus: "partially-understood",
    summary: "Jedna osoba z drużyny zgaduje w słuchawkach, a druga przekazuje jej hasło wyłącznie ruchem ust.",
    knownMechanics: [
      "Na turę losowana jest para z aktywnej drużyny: jedna osoba zgaduje, druga pokazuje hasło ruchem ust.",
      "Osoba zgadująca ma założone słuchawki z muzyką/głośnym dźwiękiem, aby nie słyszeć wypowiadanych słów.",
      "Osoba pokazująca jest całkowicie cicho; komunikuje wyłącznie ruchem ust, bez gestów i mowy ciała.",
      "Tura trwa 60 sekund; hasłem jest zazwyczaj zdanie.",
      "Każde poprawnie odgadnięte słowo jest warte 1 punkt; słowa mogą być odgadywane w dowolnej kolejności.",
      "Po zakończeniu tury gra druga drużyna z nową parą i nowym hasłem.",
      "Opcjonalny tryb audio może odtwarzać muzykę na telefonie osoby zgadującej; można też użyć własnych słuchawek i źródła dźwięku."
    ],
    openQuestions: [
      "Czy para jest losowana ponownie w każdej kolejnej rundzie, czy każdy ma wystąpić raz przed powtórką.",
      "Czy punktacja jest wspólna dla drużyny czy zapisywana także indywidualnie."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  }
];

export function canLaunchCompetition(
  item: CompetitionCatalogItem
): boolean {
  return (
    item.researchStatus === "verified" &&
    item.rulesVersion !== null &&
    item.implementationKey !== null &&
    item.verificationReference !== null &&
    item.verificationReference.trim().length > 0 &&
    item.verifiedAt !== null &&
    item.verifiedAt.trim().length > 0
  );
}

export function getCompetitionResearchQueue(): readonly CompetitionCatalogItem[] {
  return competitionCatalog.filter((item) => !canLaunchCompetition(item));
}

export function getCompetitionByKey(
  key: string
): CompetitionCatalogItem | undefined {
  return competitionCatalog.find((item) => item.key === key);
}
