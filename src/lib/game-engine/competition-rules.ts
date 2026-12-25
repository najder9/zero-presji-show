export type UstaUstaRound = {
  teamId: string;
  guesserPlayerId: string;
  moutherPlayerId: string;
  words: string[];
  prompt: string;
  guessedWordIndexes: number[];
  durationMs: number;
};

export type UstaUstaGuessResult = {
  round: UstaUstaRound;
  accepted: boolean;
  matchedWordIndex: number | null;
  scoreDelta: 0 | 1;
};

function normalizeWord(value: string): string {
  return value
    .normalize("NFC")
    .toLocaleLowerCase("pl-PL")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

/** Creates a 60-second lip-reading round. The prompt stays in the host-side state. */
export function createUstaUstaRound(input: {
  teamId: string;
  guesserPlayerId: string;
  moutherPlayerId: string;
  prompt: string;
  durationMs?: number;
}): UstaUstaRound {
  const teamId = input.teamId.trim();
  const guesserPlayerId = input.guesserPlayerId.trim();
  const moutherPlayerId = input.moutherPlayerId.trim();
  const words = input.prompt.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)?/gu) ?? [];

  if (!teamId || !guesserPlayerId || !moutherPlayerId) {
    throw new Error("USTA_USTA_REQUIRED_PLAYER");
  }
  if (guesserPlayerId === moutherPlayerId) {
    throw new Error("USTA_USTA_PLAYERS_MUST_DIFFER");
  }
  if (words.length === 0) {
    throw new Error("USTA_USTA_PROMPT_EMPTY");
  }

  const durationMs = input.durationMs ?? 60_000;
  if (!Number.isSafeInteger(durationMs) || durationMs <= 0) {
    throw new Error("USTA_USTA_INVALID_DURATION");
  }

  return {
    teamId,
    guesserPlayerId,
    moutherPlayerId,
    words,
    prompt: input.prompt.trim(),
    guessedWordIndexes: [],
    durationMs
  };
}

/**
 * Accepts one correctly spoken word at a time, in any order.
 * Repeated words in a phrase are separate scoring opportunities.
 */
export function recordUstaUstaGuess(
  round: UstaUstaRound,
  spokenGuess: string
): UstaUstaGuessResult {
  const normalizedGuess = normalizeWord(spokenGuess);
  if (!normalizedGuess) {
    return {
      round,
      accepted: false,
      matchedWordIndex: null,
      scoreDelta: 0
    };
  }

  const guessed = new Set(round.guessedWordIndexes);
  const matchedWordIndex = round.words.findIndex(
    (word, index) => !guessed.has(index) && normalizeWord(word) === normalizedGuess
  );

  if (matchedWordIndex < 0) {
    return {
      round,
      accepted: false,
      matchedWordIndex: null,
      scoreDelta: 0
    };
  }

  return {
    round: {
      ...round,
      guessedWordIndexes: [...round.guessedWordIndexes, matchedWordIndex]
    },
    accepted: true,
    matchedWordIndex,
    scoreDelta: 1
  };
}

export function getUstaUstaScore(round: UstaUstaRound): number {
  return round.guessedWordIndexes.length;
}

export function getUstaUstaRemainingWords(round: UstaUstaRound): number {
  return round.words.length - round.guessedWordIndexes.length;
}

export type UstaUstaTimedRound = {
  round: UstaUstaRound;
  startedAt: number;
  status: "running" | "completed";
  completedAt: number | null;
};

export function startUstaUstaTimer(round: UstaUstaRound, now: number): UstaUstaTimedRound {
  if (!Number.isFinite(now) || now < 0) throw new Error("USTA_USTA_INVALID_TIMESTAMP");
  return { round, startedAt: now, status: "running", completedAt: null };
}

export function getUstaUstaRemainingMs(state: UstaUstaTimedRound, now: number): number {
  if (state.status === "completed") return 0;
  if (!Number.isFinite(now) || now < state.startedAt) throw new Error("USTA_USTA_INVALID_TIMESTAMP");
  return Math.max(0, state.round.durationMs - (now - state.startedAt));
}

/** Applies a guess against the authoritative round clock; no points after expiry. */
export function submitTimedUstaUstaGuess(
  state: UstaUstaTimedRound,
  guess: string,
  now: number
): UstaUstaTimedRound & { accepted: boolean; scoreDelta: 0 | 1 } {
  if (state.status !== "running") throw new Error("USTA_USTA_ROUND_NOT_RUNNING");
  const remainingMs = getUstaUstaRemainingMs(state, now);
  if (remainingMs <= 0) {
    return {
      ...state,
      status: "completed",
      completedAt: state.startedAt + state.round.durationMs,
      accepted: false,
      scoreDelta: 0
    };
  }
  const result = recordUstaUstaGuess(state.round, guess);
  return {
    ...state,
    round: result.round,
    accepted: result.accepted,
    scoreDelta: result.scoreDelta
  };
}

export function completeUstaUstaRound(
  state: UstaUstaTimedRound,
  now: number
): UstaUstaTimedRound {
  if (state.status === "completed") return state;
  if (!Number.isFinite(now) || now < state.startedAt) throw new Error("USTA_USTA_INVALID_TIMESTAMP");
  return { ...state, status: "completed", completedAt: now };
}

/** Each team receives its own 60-second base plus one second per point it earned. */
export function getBombaTeamTimeMs(teamScore: number): number {
  if (!Number.isSafeInteger(teamScore)) throw new Error("INVALID_BOMBA_SCORE");
  return 60_000 + Math.max(0, teamScore) * 1_000;
}

/** A Merlin card can incur at most one forbidden-word penalty, then it is replaced. */
export function resolveMerlinForbiddenWords(forbiddenWordsUsed: number): {
  scoreDelta: -1 | 0;
  replaceCard: boolean;
} {
  if (!Number.isSafeInteger(forbiddenWordsUsed) || forbiddenWordsUsed < 0) {
    throw new Error("INVALID_MERLIN_FORBIDDEN_WORD_COUNT");
  }
  return forbiddenWordsUsed === 0
    ? { scoreDelta: 0, replaceCard: false }
    : { scoreDelta: -1, replaceCard: true };
}

export type NerdClockState = {
  teamIds: [string, string];
  remainingMs: [number, number];
  activeTeamIndex: 0 | 1;
  acceptedAnswers: string[];
  status: "running" | "completed";
  winnerTeamId: string | null;
  turnStartedAt: number;
};

function normalizeNerdAnswer(answer: string): string {
  return answer
    .normalize("NFC")
    .toLocaleLowerCase("pl-PL")
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/\s+/g, " ");
}

/** Variant B: both teams receive a cumulative 20-second chess clock. */
export function createNerdClock(
  teamOneId: string,
  teamTwoId: string,
  now: number,
  initialTimeMs = 20_000
): NerdClockState {
  if (!teamOneId.trim() || !teamTwoId.trim() || teamOneId === teamTwoId) {
    throw new Error("INVALID_NERD_TEAMS");
  }
  if (!Number.isFinite(now) || now < 0) throw new Error("INVALID_NERD_TIMESTAMP");
  if (!Number.isSafeInteger(initialTimeMs) || initialTimeMs <= 0) {
    throw new Error("INVALID_NERD_CLOCK_DURATION");
  }
  return {
    teamIds: [teamOneId, teamTwoId],
    remainingMs: [initialTimeMs, initialTimeMs],
    activeTeamIndex: 0,
    acceptedAnswers: [],
    status: "running",
    winnerTeamId: null,
    turnStartedAt: now
  };
}

/**
 * The host/host AI judges correctness. Only a correct, non-empty, unique
 * answer passes the turn. Incorrect or repeated answers keep the same clock running.
 */
export function submitNerdAnswer(
  state: NerdClockState,
  answer: string,
  isCorrect: boolean,
  now: number
): NerdClockState {
  if (state.status !== "running") throw new Error("NERD_CLOCK_NOT_RUNNING");
  if (!Number.isFinite(now) || now < state.turnStartedAt) {
    throw new Error("INVALID_NERD_TIMESTAMP");
  }

  const elapsed = now - state.turnStartedAt;
  const active = state.activeTeamIndex;
  const remaining = Math.max(0, state.remainingMs[active] - elapsed);
  const nextRemaining: [number, number] = [...state.remainingMs];
  nextRemaining[active] = remaining;

  if (remaining <= 0) {
    return {
      ...state,
      remainingMs: nextRemaining,
      status: "completed",
      winnerTeamId: state.teamIds[active === 0 ? 1 : 0],
      turnStartedAt: now
    };
  }

  const answerKey = normalizeNerdAnswer(answer);
  const isUnique = answerKey.length > 0 &&
    !state.acceptedAnswers.includes(answerKey);
  const accepted = isCorrect && isUnique;

  if (!accepted) {
    return { ...state, remainingMs: nextRemaining, turnStartedAt: now };
  }

  const nextIndex = active === 0 ? 1 : 0;
  return {
    ...state,
    remainingMs: nextRemaining,
    activeTeamIndex: nextIndex,
    acceptedAnswers: [...state.acceptedAnswers, answerKey],
    turnStartedAt: now
  };
}

export function getNerdClockRemainingMs(state: NerdClockState, now: number): number {
  if (state.status !== "running") {
    return state.remainingMs[state.activeTeamIndex];
  }
  const elapsed = Math.max(0, now - state.turnStartedAt);
  return Math.max(0, state.remainingMs[state.activeTeamIndex] - elapsed);
}

export type RevolverRound = {
  secretWord: string;
  teamIds: [string, string];
  clueGiverIds: [string, string];
  activeTeamIndex: 0 | 1;
  attemptCount: number;
  status: "running" | "completed";
  winnerTeamId: string | null;
  timerDurationMs: null;
};

function normalizeRevolverWord(value: string): string {
  return value
    .normalize("NFC")
    .toLocaleLowerCase("pl-PL")
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

/** Rewolwer is untimed: teams alternate until one guesses the shared word. */
export function createRevolverRound(input: {
  secretWord: string;
  teamOneId: string;
  teamTwoId: string;
  teamOneClueGiverId: string;
  teamTwoClueGiverId: string;
}): RevolverRound {
  const secretWord = normalizeRevolverWord(input.secretWord);
  if (!secretWord || /\s/u.test(secretWord)) {
    throw new Error("REVOLVER_REQUIRES_ONE_WORD");
  }
  if (!input.teamOneId.trim() || !input.teamTwoId.trim() ||
      input.teamOneId === input.teamTwoId) {
    throw new Error("INVALID_REVOLVER_TEAMS");
  }
  if (!input.teamOneClueGiverId.trim() || !input.teamTwoClueGiverId.trim() ||
      input.teamOneClueGiverId === input.teamTwoClueGiverId) {
    throw new Error("INVALID_REVOLVER_CLUE_GIVERS");
  }
  return {
    secretWord,
    teamIds: [input.teamOneId, input.teamTwoId],
    clueGiverIds: [input.teamOneClueGiverId, input.teamTwoClueGiverId],
    activeTeamIndex: 0,
    attemptCount: 0,
    status: "running",
    winnerTeamId: null,
    timerDurationMs: null
  };
}

export function submitRevolverGuess(
  round: RevolverRound,
  guess: string
): RevolverRound {
  if (round.status !== "running") throw new Error("REVOLVER_ROUND_NOT_RUNNING");
  const normalizedGuess = normalizeRevolverWord(guess);
  if (!normalizedGuess) throw new Error("REVOLVER_GUESS_EMPTY");

  const correct = normalizedGuess === round.secretWord;
  if (correct) {
    return {
      ...round,
      attemptCount: round.attemptCount + 1,
      status: "completed",
      winnerTeamId: round.teamIds[round.activeTeamIndex]
    };
  }

  return {
    ...round,
    attemptCount: round.attemptCount + 1,
    activeTeamIndex: round.activeTeamIndex === 0 ? 1 : 0
  };
}

/** A Gra na P clue may contain only words beginning with the letter P. */
export function resolveGraNaPClue(clue: string): {
  valid: boolean;
  targetForfeited: boolean;
  scoreDelta: 0;
} {
  const words = clue.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length === 0) throw new Error("GRA_NA_P_EMPTY_CLUE");
  const valid = words.every((word) => word.toLocaleLowerCase("pl-PL").startsWith("p"));
  return {
    valid,
    targetForfeited: !valid,
    scoreDelta: 0
  };
}


export type UstaUstaPrivateAssignment = {
  playerId: string;
  privateKind: "usta-usta";
  payload: {
    role: "guesser" | "mouther";
    prompt?: string;
    instructions: string;
  };
};

/**
 * Builds strictly separated phone payloads: only the mouther receives the
 * phrase, while the guesser receives headphone instructions without answers.
 */
export function createUstaUstaPrivateAssignments(round: UstaUstaRound): UstaUstaPrivateAssignment[] {
  const prompt = round.prompt;
  if (!prompt.trim()) throw new Error("USTA_USTA_PROMPT_EMPTY");
  if (round.guesserPlayerId === round.moutherPlayerId) {
    throw new Error("USTA_USTA_PLAYERS_MUST_DIFFER");
  }

  return [
    {
      playerId: round.guesserPlayerId,
      privateKind: "usta-usta",
      payload: {
        role: "guesser",
        instructions: "Załóż słuchawki, włącz dźwięk i odgaduj słowa odczytywane z ruchu ust."
      }
    },
    {
      playerId: round.moutherPlayerId,
      privateKind: "usta-usta",
      payload: {
        role: "mouther",
        prompt,
        instructions: "Przekazuj hasło wyłącznie ruchem ust. Nie mów i nie używaj gestów."
      }
    }
  ];
}

export type BombaRound = {
  teamIds: [string, string];
  scoreAtStart: [number, number];
  remainingMs: [number, number];
  startedAt: number;
  teamTurnStartedAt: number;
  activeTeamIndex: 0 | 1;
  currentPrompt: string;
  promptsUsed: number;
  status: "running" | "completed";
  winnerTeamId: string | null;
  completedAt: number | null;
};

function normalizeBombaPrompt(prompt: string): string {
  return prompt.normalize("NFC").trim().replace(/\s+/gu, " ");
}

const BOMBA_PROMPTS = [
  "Czarna kawa", "Zimny prysznic", "Wielki wybuch", "Tajny agent", "Kosmiczna podróż",
  "Złota rybka", "Szybki pociąg", "Cicha noc", "Dziki zachód", "Gorący ziemniak",
  "Biały niedźwiedź", "Szklany sufit", "Mokra włoszka", "Stary zegar", "Pusta lodówka",
  "Krzywy uśmiech", "Morska fala", "Czerwony dywan", "Słodki sen", "Czarna dziura",
  "Latający dywan", "Twardy orzech", "Wolny elektron", "Zielone światło", "Srebrny ekran",
  "Pechowy numer", "Wielka stopa", "Złoty medal", "Gorąca czekolada", "Tajemniczy ogród",
  "Pirat drogowy", "Kosmiczny pył", "Późny autobus", "Krótka piłka", "Błędne koło",
  "Płonący las", "Szalony naukowiec", "Mały książę", "Czarny charakter", "Szybka randka",
  "Zimna wojna", "Prawa ręka", "Lewa noga", "Wysokie napięcie", "Słaba bateria",
  "Wielki ekran", "Tłuste włosy", "Ptasie mleczko", "Ukryta kamera", "Głucha cisza",
  "Błyskawiczna dostawa", "Złamane serce", "Piąta klepka", "Ostatni dzwonek", "Gruba ryba",
  "Nocny marek", "Sztuczna inteligencja", "Czerwony alarm", "Złoty środek", "Cienki lód"
] as const;

/** Draws a fresh random two-word prompt from the built-in Bomba deck. */
export function getRandomBombaPrompt(excludedPrompts: string[] = [], random: () => number = Math.random): string {
  const excluded = new Set(excludedPrompts.map(normalizeBombaPrompt).map((value) => value.toLocaleLowerCase("pl-PL")));
  const available = BOMBA_PROMPTS.filter((prompt) => !excluded.has(normalizeBombaPrompt(prompt).toLocaleLowerCase("pl-PL")));
  if (available.length === 0) throw new Error("BOMBA_PROMPT_DECK_EXHAUSTED");
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new Error("INVALID_RANDOM_SAMPLE");
  return available[Math.floor(sample * available.length)];
}

/**
 * Each team has an independent chess-style clock: 60 seconds plus its own
 * pre-finale score. The team with more time starts; ties use the host's
 * deterministic/randomized tie-break selection.
 */
export function createBombaRound(input: {
  teamOneId: string;
  teamTwoId: string;
  teamOneScore: number;
  teamTwoScore: number;
  startingTeamIndex: 0 | 1;
  firstPrompt: string;
  now: number;
}): BombaRound {
  if (!input.teamOneId.trim() || !input.teamTwoId.trim() || input.teamOneId === input.teamTwoId) {
    throw new Error("INVALID_BOMBA_TEAMS");
  }
  if (!Number.isSafeInteger(input.teamOneScore) || !Number.isSafeInteger(input.teamTwoScore)) {
    throw new Error("INVALID_BOMBA_SCORE");
  }
  if (input.startingTeamIndex !== 0 && input.startingTeamIndex !== 1) throw new Error("INVALID_BOMBA_STARTING_TEAM");
  if (!Number.isFinite(input.now) || input.now < 0) throw new Error("INVALID_BOMBA_TIMESTAMP");
  const firstPrompt = normalizeBombaPrompt(input.firstPrompt);
  if (!firstPrompt) throw new Error("BOMBA_PROMPT_EMPTY");
  if (firstPrompt.split(/\s+/u).length !== 2) throw new Error("BOMBA_PROMPT_MUST_HAVE_TWO_WORDS");

  const remainingMs: [number, number] = [
    getBombaTeamTimeMs(input.teamOneScore),
    getBombaTeamTimeMs(input.teamTwoScore)
  ];
  const activeTeamIndex: 0 | 1 = remainingMs[0] > remainingMs[1] ? 0
    : remainingMs[1] > remainingMs[0] ? 1 : input.startingTeamIndex;

  return {
    teamIds: [input.teamOneId, input.teamTwoId],
    scoreAtStart: [input.teamOneScore, input.teamTwoScore],
    remainingMs,
    startedAt: input.now,
    teamTurnStartedAt: input.now,
    activeTeamIndex,
    currentPrompt: firstPrompt,
    promptsUsed: 1,
    status: "running",
    winnerTeamId: null,
    completedAt: null
  };
}

export function getBombaTeamRemainingMs(state: BombaRound, teamIndex: 0 | 1, now: number): number {
  if (state.status === "completed") return state.remainingMs[teamIndex];
  if (!Number.isFinite(now) || now < state.teamTurnStartedAt) throw new Error("INVALID_BOMBA_TIMESTAMP");
  const elapsed = teamIndex === state.activeTeamIndex ? now - state.teamTurnStartedAt : 0;
  return Math.max(0, state.remainingMs[teamIndex] - elapsed);
}

export function getBombaRemainingMs(state: BombaRound, now: number): number {
  return getBombaTeamRemainingMs(state, state.activeTeamIndex, now);
}

/** A wrong answer keeps the same team, prompt and running clock. */
export function submitBombaWrongAnswer(state: BombaRound): BombaRound {
  if (state.status !== "running") throw new Error("BOMBA_ROUND_NOT_RUNNING");
  return state;
}

/** A correct answer stops the current team's clock and starts the opponent's clock. */
export function passBombaAfterCorrectGuess(state: BombaRound, nextPrompt: string, now: number): BombaRound {
  if (state.status !== "running") throw new Error("BOMBA_ROUND_NOT_RUNNING");
  const prompt = normalizeBombaPrompt(nextPrompt);
  if (!prompt) throw new Error("BOMBA_PROMPT_EMPTY");
  if (prompt.split(/\s+/u).length !== 2) throw new Error("BOMBA_PROMPT_MUST_HAVE_TWO_WORDS");
  if (!Number.isFinite(now) || now < state.teamTurnStartedAt) throw new Error("INVALID_BOMBA_TIMESTAMP");

  const activeIndex = state.activeTeamIndex;
  const remaining = Math.max(0, state.remainingMs[activeIndex] - (now - state.teamTurnStartedAt));
  if (remaining === 0) {
    return {
      ...state,
      remainingMs: activeIndex === 0 ? [0, state.remainingMs[1]] : [state.remainingMs[0], 0],
      status: "completed",
      winnerTeamId: state.teamIds[activeIndex === 0 ? 1 : 0],
      completedAt: now
    };
  }
  const nextIndex: 0 | 1 = activeIndex === 0 ? 1 : 0;
  const nextRemaining: [number, number] = [...state.remainingMs];
  nextRemaining[activeIndex] = remaining;
  return {
    ...state,
    remainingMs: nextRemaining,
    activeTeamIndex: nextIndex,
    teamTurnStartedAt: now,
    currentPrompt: prompt,
    promptsUsed: state.promptsUsed + 1
  };
}

/** The team whose active clock reaches zero loses the whole show. */
export function expireBombaRound(state: BombaRound, now: number): BombaRound {
  if (state.status === "completed") return state;
  if (!Number.isFinite(now) || now < state.teamTurnStartedAt) throw new Error("INVALID_BOMBA_TIMESTAMP");
  if (getBombaRemainingMs(state, now) > 0) throw new Error("BOMBA_CLOCK_NOT_EXPIRED");
  const losingIndex = state.activeTeamIndex;
  const remaining: [number, number] = [...state.remainingMs];
  remaining[losingIndex] = 0;
  return {
    ...state,
    remainingMs: remaining,
    status: "completed",
    winnerTeamId: state.teamIds[losingIndex === 0 ? 1 : 0],
    completedAt: now
  };
}

export type BombaPrivateAssignment = {
  playerId: string;
  privateKind: "bomba";
  payload: {
    role: "describer" | "guesser" | "waiting";
    prompt?: string;
    team_order: 1 | 2;
    instruction: string;
  };
};

/** Assigns a private Bomba role to every player; only the active describer gets the prompt. */
export function createBombaPrivateAssignments(input: {
  describerOneId: string;
  describerTwoId: string;
  teamOnePlayerIds: string[];
  teamTwoPlayerIds: string[];
  activeTeamIndex: 0 | 1;
  prompt: string;
}): BombaPrivateAssignment[] {
  const one = [...new Set(input.teamOnePlayerIds.map((id) => id.trim()).filter(Boolean))];
  const two = [...new Set(input.teamTwoPlayerIds.map((id) => id.trim()).filter(Boolean))];
  const allIds = [...one, ...two];
  if (one.length < 2 || two.length < 2 || new Set(allIds).size !== allIds.length) {
    throw new Error("BOMBA_TEAMS_REQUIRE_TWO_DISTINCT_PLAYERS");
  }
  if (!one.includes(input.describerOneId) || !two.includes(input.describerTwoId)) {
    throw new Error("BOMBA_DESCRIBER_NOT_IN_TEAM");
  }
  if (input.describerOneId === input.describerTwoId) throw new Error("BOMBA_DESCRIBERS_MUST_BE_DISTINCT");
  const prompt = normalizeBombaPrompt(input.prompt);
  if (!prompt || prompt.split(/\s+/u).length !== 2) throw new Error("BOMBA_PROMPT_MUST_HAVE_TWO_WORDS");

  const assignments: BombaPrivateAssignment[] = [];
  for (const [teamIndex, ids] of [[0, one], [1, two]] as const) {
    const active = teamIndex === input.activeTeamIndex;
    const describerId = teamIndex === 0 ? input.describerOneId : input.describerTwoId;
    for (const playerId of ids) {
      if (active && playerId === describerId) {
        assignments.push({
          playerId,
          privateKind: "bomba",
          payload: {
            role: "describer",
            prompt,
            team_order: teamIndex === 0 ? 1 : 2,
            instruction: "Opisuj hasło wyłącznie słowami. Nie używaj słów z hasła ani ich odmian; nie gestykuluj i niczego nie pokazuj. Reszta Twojej drużyny zgaduje."
          }
        });
      } else if (active) {
        assignments.push({
          playerId,
          privateKind: "bomba",
          payload: {
            role: "guesser",
            team_order: teamIndex === 0 ? 1 : 2,
            instruction: "Twoja drużyna trzyma bombę. Zgaduj wspólnie z pozostałymi. Hasło zna tylko opisujący — nie zaglądaj na jego ekran."
          }
        });
      } else {
        assignments.push({
          playerId,
          privateKind: "bomba",
          payload: {
            role: "waiting",
            team_order: teamIndex === 0 ? 1 : 2,
            instruction: "Bomba jest u przeciwników. Przygotuj się — gdy przejmie ją Twoja drużyna, wszyscy poza opisującym będą zgadywać."
          }
        });
      }
    }
  }
  return assignments;
}

export type GraNaPTimedRound = {
  teamId: string;
  clueGiverId: string;
  targetWord: string;
  startedAt: number;
  durationMs: number;
  correctCount: number;
  forfeitedCount: number;
  attemptCount: number;
  status: "running" | "completed";
  completedAt: number | null;
};

function normalizeGraNaPTarget(target: string): string {
  return target.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function createGraNaPTimedRound(input: {
  teamId: string;
  clueGiverId: string;
  targetWord: string;
  now: number;
}): GraNaPTimedRound {
  const targetWord = normalizeGraNaPTarget(input.targetWord);
  if (!input.teamId.trim() || !input.clueGiverId.trim()) throw new Error("GRA_NA_P_PLAYER_REQUIRED");
  if (!targetWord || targetWord.split(/\s+/u).length !== 1) throw new Error("GRA_NA_P_TARGET_MUST_BE_ONE_WORD");
  if (!Number.isFinite(input.now) || input.now < 0) throw new Error("INVALID_GRA_NA_P_TIMESTAMP");
  return {
    teamId: input.teamId,
    clueGiverId: input.clueGiverId,
    targetWord,
    startedAt: input.now,
    durationMs: 60_000,
    correctCount: 0,
    forfeitedCount: 0,
    attemptCount: 0,
    status: "running",
    completedAt: null
  };
}

export function getGraNaPRemainingMs(round: GraNaPTimedRound, now: number): number {
  if (round.status === "completed") return 0;
  if (!Number.isFinite(now) || now < round.startedAt) throw new Error("INVALID_GRA_NA_P_TIMESTAMP");
  return Math.max(0, round.durationMs - (now - round.startedAt));
}

export function recordGraNaPCorrectGuess(round: GraNaPTimedRound, nextTargetWord: string): GraNaPTimedRound {
  if (round.status !== "running") throw new Error("GRA_NA_P_ROUND_NOT_RUNNING");
  const targetWord = normalizeGraNaPTarget(nextTargetWord);
  if (!targetWord || targetWord.split(/\s+/u).length !== 1) throw new Error("GRA_NA_P_TARGET_MUST_BE_ONE_WORD");
  return { ...round, targetWord, correctCount: round.correctCount + 1, attemptCount: round.attemptCount + 1 };
}

export function forfeitGraNaPTarget(round: GraNaPTimedRound, nextTargetWord: string): GraNaPTimedRound {
  if (round.status !== "running") throw new Error("GRA_NA_P_ROUND_NOT_RUNNING");
  const targetWord = normalizeGraNaPTarget(nextTargetWord);
  if (!targetWord || targetWord.split(/\s+/u).length !== 1) throw new Error("GRA_NA_P_TARGET_MUST_BE_ONE_WORD");
  return { ...round, targetWord, forfeitedCount: round.forfeitedCount + 1, attemptCount: round.attemptCount + 1 };
}

export function completeGraNaPRound(round: GraNaPTimedRound, now: number): GraNaPTimedRound {
  if (round.status !== "running") return round;
  if (getGraNaPRemainingMs(round, now) > 0) throw new Error("GRA_NA_P_CLOCK_NOT_EXPIRED");
  return { ...round, status: "completed", completedAt: round.startedAt + round.durationMs };
}


export type CichoTamRound = {
  teamId: string; actorPlayerId: string; targetText: string; startedAt: number;
  durationMs: number; correctCount: number; attemptCount: number; status: "running" | "completed";
};
export function createCichoTamRound(input: { teamId: string; actorPlayerId: string; targetText: string; now: number }): CichoTamRound {
  const targetText = input.targetText.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (!input.teamId.trim() || !input.actorPlayerId.trim()) throw new Error("CICHO_TAM_PLAYER_REQUIRED");
  if (!targetText) throw new Error("CICHO_TAM_TARGET_REQUIRED");
  if (!Number.isFinite(input.now) || input.now < 0) throw new Error("INVALID_CICHO_TAM_TIMESTAMP");
  return { teamId: input.teamId, actorPlayerId: input.actorPlayerId, targetText, startedAt: input.now, durationMs: 60_000, correctCount: 0, attemptCount: 0, status: "running" };
}
export function getCichoTamRemainingMs(round: CichoTamRound, now: number): number {
  if (round.status === "completed") return 0;
  if (!Number.isFinite(now) || now < round.startedAt) throw new Error("INVALID_CICHO_TAM_TIMESTAMP");
  return Math.max(0, round.durationMs - (now - round.startedAt));
}
export function recordCichoTamCorrect(round: CichoTamRound, nextTarget: string): CichoTamRound {
  if (round.status !== "running") throw new Error("CICHO_TAM_ROUND_NOT_RUNNING");
  const targetText = nextTarget.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (!targetText) throw new Error("CICHO_TAM_TARGET_REQUIRED");
  return { ...round, targetText, correctCount: round.correctCount + 1, attemptCount: round.attemptCount + 1 };
}


export type SzpiegPlayer = { playerId: string; nickname?: string };
export type SzpiegPrivateAssignment = {
  playerId: string;
  privateKind: "szpieg";
  payload: {
    role: "spy" | "location-holder";
    location?: string;
    instruction: string;
  };
};
export type SzpiegRound = {
  players: SzpiegPlayer[];
  spyPlayerId: string;
  location: string;
  roundNumber: number;
  status: "dealt" | "running" | "completed";
};

/**
 * Deals exactly one spy card. Randomness is injectable for deterministic tests;
 * no previous spy id is considered, so consecutive repeats remain possible.
 */
export function createSzpiegRound(input: {
  players: SzpiegPlayer[];
  location: string;
  roundNumber: number;
  random?: () => number;
}): SzpiegRound {
  const players = input.players.map((player) => ({
    playerId: player.playerId.trim(),
    ...(player.nickname ? { nickname: player.nickname.trim() } : {})
  }));
  const location = input.location.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (players.length < 2 || players.some((player) => !player.playerId) ||
      new Set(players.map((player) => player.playerId)).size !== players.length) {
    throw new Error("SZPIEG_REQUIRES_TWO_DISTINCT_PLAYERS");
  }
  if (!location) throw new Error("SZPIEG_LOCATION_REQUIRED");
  if (!Number.isSafeInteger(input.roundNumber) || input.roundNumber < 1) {
    throw new Error("SZPIEG_INVALID_ROUND_NUMBER");
  }
  const random = input.random ?? Math.random;
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new Error("SZPIEG_INVALID_RANDOM_VALUE");
  }
  const spyIndex = Math.floor(sample * players.length);
  return {
    players,
    spyPlayerId: players[spyIndex].playerId,
    location,
    roundNumber: input.roundNumber,
    status: "dealt"
  };
}

/** The spy never receives the secret location; all other players receive the same location. */
export function createSzpiegPrivateAssignments(round: SzpiegRound): SzpiegPrivateAssignment[] {
  return round.players.map((player) => player.playerId === round.spyPlayerId
    ? {
        playerId: player.playerId,
        privateKind: "szpieg" as const,
        payload: {
          role: "spy" as const,
          instruction: "Jesteś szpiegiem. Spróbuj odkryć tajną lokalizację, nie zdradzając swojej roli."
        }
      }
    : {
        playerId: player.playerId,
        privateKind: "szpieg" as const,
        payload: {
          role: "location-holder" as const,
          location: round.location,
          instruction: "Zapamiętaj lokalizację. Odpowiadaj naturalnie, nie ułatwiając szpiegowi jej odgadnięcia."
        }
      });
}
