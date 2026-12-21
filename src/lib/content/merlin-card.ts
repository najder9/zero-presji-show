export type MerlinGeneratedCard = {
  characterName: string;
  category: "real_person" | "fictional_character";
  aliases: string[];
  forbiddenWords: [string, string, string];
};

export function normalizeMerlinName(value: string): string {
  return value
    .replace(/[łŁ]/g, "l")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pl-PL")
    .replace(/[^a-z0-9]+/g, "");
}

function readStringArray(value: unknown, maximum: number): string[] {
  if (!Array.isArray(value) || value.length > maximum) {
    throw new Error("INVALID_MERLIN_CARD_ARRAY");
  }

  return value.map((entry) => {
    if (typeof entry !== "string") throw new Error("INVALID_MERLIN_CARD_TEXT");
    const clean = entry.trim();
    if (clean.length < 2 || clean.length > 120) {
      throw new Error("INVALID_MERLIN_CARD_TEXT_LENGTH");
    }
    return clean;
  });
}

/**
 * Validates untrusted model output after Structured Outputs parsing.
 * JSON schema constrains the response shape; this enforces game-specific rules.
 */
export function parseMerlinGeneratedCard(value: unknown): MerlinGeneratedCard {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("INVALID_MERLIN_CARD_RESPONSE");
  }

  const record = value as Record<string, unknown>;
  if (typeof record.character_name !== "string") {
    throw new Error("INVALID_MERLIN_CHARACTER_NAME");
  }

  const characterName = record.character_name.trim();
  if (characterName.length < 2 || characterName.length > 120) {
    throw new Error("INVALID_MERLIN_CHARACTER_NAME");
  }

  if (
    record.category !== "real_person" &&
    record.category !== "fictional_character"
  ) {
    throw new Error("INVALID_MERLIN_CHARACTER_CATEGORY");
  }

  const aliases = readStringArray(record.aliases, 6);
  const forbiddenWords = readStringArray(record.forbidden_words, 3);

  if (forbiddenWords.length !== 3) {
    throw new Error("MERLIN_REQUIRES_THREE_FORBIDDEN_WORDS");
  }

  const nameKeys = [characterName, ...aliases].map(normalizeMerlinName);
  if (nameKeys.some((name) => name.length < 2) || new Set(nameKeys).size !== nameKeys.length) {
    throw new Error("DUPLICATE_ALIAS_IN_MERLIN_CARD");
  }

  const tabooKeys = forbiddenWords.map(normalizeMerlinName);
  if (tabooKeys.some((word) => word.length < 2) || new Set(tabooKeys).size !== 3) {
    throw new Error("MERLIN_FORBIDDEN_WORDS_MUST_BE_DISTINCT");
  }

  return {
    characterName,
    category: record.category,
    aliases,
    forbiddenWords: forbiddenWords as [string, string, string]
  };
}
