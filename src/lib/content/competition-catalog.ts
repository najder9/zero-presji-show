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

const partiallyUnderstood: readonly CompetitionCatalogItem[] = [
  {
    key: "szpieg",
    title: "Szpieg",
    researchStatus: "partially-understood",
    summary: "Jeden uczestnik jest szpiegiem i nie zna wspólnego miejsca znanego pozostałym graczom.",
    knownMechanics: [
      "Pozostali gracze znają wspólne miejsce.",
      "Szpieg próbuje ustalić miejsce i nie zostać wykrytym.",
      "Uczestnicy odpowiadają na pytania lub rozmawiają, aby rozpoznać szpiega."
    ],
    openQuestions: [
      "Dokładna kolejność pytań i odpowiedzi.",
      "Limity czasu, pytań i prób.",
      "Warunki zwycięstwa oraz pełna punktacja."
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
    summary: "Jeden uczestnik odgaduje hasła, a drugi podpowiada jednosłownymi hasłami na literę P.",
    knownMechanics: [
      "Podpowiedzi muszą zaczynać się na literę P.",
      "W jednym opisanym wariancie runda trwa minutę.",
      "Nie wolno wypowiedzieć odgadywanego hasła."
    ],
    openQuestions: [
      "Pełna lista zakazanych podpowiedzi i wyjątków.",
      "Obsługa powtórzeń, odmian i odpowiedzi częściowych.",
      "Dokładne warunki punktowania."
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
    summary: "Po jednej osobie z każdej drużyny zna hasło i naprowadza współgracza jednym słowem.",
    knownMechanics: [
      "Drużyny próbują odgadnąć wspólne hasło.",
      "Podpowiedź jest jednowyrazowa.",
      "Drużyny próbują naprzemiennie."
    ],
    openQuestions: [
      "Co dokładnie jest legalną podpowiedzią.",
      "Jak rozstrzygać podpowiedzi niejednoznaczne.",
      "Co następuje po wyczerpaniu prób."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "zero-presji-final-bomb",
    title: "Zero Presji / finał z bombą",
    researchStatus: "partially-understood",
    summary: "Drużyny przekazują tykającą bombę po odgadnięciu hasła; wybuch kończy konkurencję porażką drużyny trzymającej bombę.",
    knownMechanics: [
      "Drużyny przekazują sobie tykającą bombę.",
      "Przekazanie następuje po odgadnięciu hasła.",
      "W jednym wariancie opóźnienie zależy od przewagi z wcześniejszego etapu."
    ],
    openQuestions: [
      "Która wersja wykorzystuje dzielenie przez 2, a która przez 3.",
      "Precyzyjne zasady opóźnienia i momentu sięgnięcia po hasło.",
      "Warunki rozstrzygania oraz punktacja wariantów."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "merlin-monroe",
    title: "Merlin, Monro",
    aliases: ["Merlin Monroe", "Marilyn Monroe"],
    researchStatus: "partially-understood",
    summary: "Gra w odgadywanie prawdziwych lub fikcyjnych postaci na podstawie opisu współgracza, z trzema zakazanymi słowami przypisanymi do każdej karty.",
    knownMechanics: [
      "Jedna osoba opisuje postać, a druga osoba z jej drużyny ją odgaduje.",
      "Karta zawiera trzy zakazane słowa przypisane do postaci.",
      "Użycie zakazanego słowa lub odrzucenie karty skutkuje punktem ujemnym według opisów w odcinkach #2 i #9.",
      "W odcinkach #2 i #9 tura jest ograniczona do około jednej minuty; celem jest odgadnięcie jak największej liczby postaci.",
      "Drużyny grają naprzemiennie; w #2 kolejna osoba rozpoczyna nową turę po zakończeniu poprzedniej.",
      "Dialog o punktach w #2 jest zgodny z hipotezą +1 za poprawnie odgadniętą kartę, ale wymaga sprawdzenia na nagraniu.",
      "W materiałach pojawiają się postaci prawdziwe i fikcyjne.",
      "Cyfrowy prototyp może losować z prywatnej talii bez powtórek aż do wyczerpania puli; to decyzja implementacyjna, nie potwierdzona zasada telewizyjnego wydania."
    ],
    openQuestions: [
      "Potwierdzić na nagraniu, że poprawna odpowiedź zawsze daje dokładnie +1 punkt; transkrypcja #2 jedynie mocno to sugeruje.",
      "Czy drużyny grają naprzemiennie pełnymi minutowymi turami oraz jak dokładnie zmieniają się role opisującego i zgadującego.",
      "Czy można wrócić do wcześniej odrzuconej karty lub hasła.",
      "Jak rozstrzygać nazwiska, pseudonimy, warianty odpowiedzi i częściowo poprawne odpowiedzi.",
      "Kto widzi trzy zakazane słowa: wyłącznie opisujący czy również prowadzący.",
      "Czy w każdym odcinku obowiązuje identyczny limit czasu i punktacja."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  },
  {
    key: "jopek",
    title: "Jopek",
    researchStatus: "partially-understood",
    summary: "W przytoczonym wariancie każda drużyna ma jeden jopek na odcinek, używany w określonej sytuacji.",
    knownMechanics: [
      "Wariant opisany w materiałach daje każdej drużynie jeden jopek na odcinek.",
      "Można go użyć tylko wtedy, gdy drużyna przegrywa.",
      "Podwaja punkty zdobyte w następnej grze."
    ],
    openQuestions: [
      "Czy zasada obowiązuje w całym formacie czy tylko w wybranych odcinkach.",
      "Dokładny moment deklaracji i sposób wykorzystania.",
      "Jak obsługiwać remisy lub gry bez punktów."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  }
];

const needsResearchTitles = [
  ["bomba", "Bomba"],
  ["dylematy", "Dylematy"],
  ["small-talk", "Small Talk"],
  ["usta-usta", "Usta Usta"],
  ["gra-nerda", "Gra Nerda / Zegar Nerda"],
  ["familiada", "Familiada"],
  ["9-5-sekundy", "9.5 sekundy"],
  ["ankietowani", "Ankietowani"],
  ["ciche-tam", "Ciche tam / Quiet there!"],
  ["tire-shot", "Tire Shot / Strzał w oponę"],
  ["para-rira-raj", "Para Rira Raj"]
] as const;

const needsResearch: readonly CompetitionCatalogItem[] = needsResearchTitles.map(
  ([key, title]) => ({
    key,
    title,
    researchStatus: "needs-research" as const,
    summary: "Nazwa została odnotowana; mechanika nie jest jeszcze potwierdzona.",
    knownMechanics: [],
    openQuestions: [
      "Zweryfikować pełną konkurencję w oryginalnym nagraniu.",
      "Ustalić warianty, kolejność, warunki zakończenia i punktację."
    ],
    rulesVersion: null,
    implementationKey: null,
    verificationReference: null,
    verifiedAt: null
  })
);

export const competitionCatalog: readonly CompetitionCatalogItem[] = [
  ...partiallyUnderstood,
  ...needsResearch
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
