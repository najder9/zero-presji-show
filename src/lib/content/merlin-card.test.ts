import { describe, expect, it } from "vitest";
import { normalizeMerlinName, parseMerlinGeneratedCard } from "./merlin-card";

describe("Merlin AI card validation", () => {
  it("accepts a complete card with three unique taboo words and aliases", () => {
    expect(parseMerlinGeneratedCard({
      character_name: "Michał Wiśniewski",
      category: "real_person",
      aliases: ["Ich Troje"],
      forbidden_words: ["czerwone włosy", "piosenkarz", "zespół"]
    })).toMatchObject({
      characterName: "Michał Wiśniewski",
      category: "real_person",
      aliases: ["Ich Troje"],
      forbiddenWords: ["czerwone włosy", "piosenkarz", "zespół"]
    });
  });

  it("normalizes Polish diacritics and punctuation for duplicate detection", () => {
    expect(normalizeMerlinName("Żółć & Gęślą")).toBe("zolcgesla");
  });

  it("rejects cards without exactly three forbidden words", () => {
    expect(() => parseMerlinGeneratedCard({
      character_name: "Postać",
      category: "fictional_character",
      aliases: [],
      forbidden_words: ["jeden", "dwa"]
    })).toThrow("MERLIN_REQUIRES_THREE_FORBIDDEN_WORDS");
  });

  it("rejects duplicate taboo words after normalization", () => {
    expect(() => parseMerlinGeneratedCard({
      character_name: "Postać",
      category: "fictional_character",
      aliases: [],
      forbidden_words: ["Książę", "ksiaze", "Inne"]
    })).toThrow("MERLIN_FORBIDDEN_WORDS_MUST_BE_DISTINCT");
  });

  it("rejects an alias that is the character name in a different form", () => {
    expect(() => parseMerlinGeneratedCard({
      character_name: "Robert Lewandowski",
      category: "real_person",
      aliases: ["Robert-Lewandowski"],
      forbidden_words: ["piłka", "klub", "gol"]
    })).toThrow("DUPLICATE_ALIAS_IN_MERLIN_CARD");
  });
});
