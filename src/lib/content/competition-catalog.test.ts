import { describe, expect, it } from "vitest";
import {
  canLaunchCompetition,
  competitionCatalog,
  getCompetitionByKey
} from "./competition-catalog";

describe("competition research gate", () => {
  it("keeps every real catalogue game blocked until source verification is complete", () => {
    expect(competitionCatalog.length).toBeGreaterThan(0);
    expect(competitionCatalog.filter(canLaunchCompetition)).toEqual([]);
  });

  it("records Merlin, Monro with the source spelling and searchable aliases", () => {
    const item = getCompetitionByKey("merlin-monroe");

    expect(item).toBeDefined();
    expect(item?.title).toBe("Merlin, Monro");
    expect(item?.aliases).toContain("Merlin Monroe");
    expect(item?.aliases).toContain("Marilyn Monroe");
    expect(canLaunchCompetition(item!)).toBe(false);
  });

  it("does not accept an otherwise verified item without a source reference", () => {
    const incomplete = {
      key: "incomplete",
      title: "Incomplete fixture",
      researchStatus: "verified" as const,
      summary: "Fixture",
      knownMechanics: [],
      openQuestions: [],
      rulesVersion: "1.0",
      implementationKey: "incomplete-v1",
      verificationReference: null,
      verifiedAt: "2026-12-21T00:00:00.000Z"
    };

    expect(canLaunchCompetition(incomplete)).toBe(false);
  });

  it("does not accept an otherwise verified item without a verification date", () => {
    const incomplete = {
      key: "incomplete",
      title: "Incomplete fixture",
      researchStatus: "verified" as const,
      summary: "Fixture",
      knownMechanics: [],
      openQuestions: [],
      rulesVersion: "1.0",
      implementationKey: "incomplete-v1",
      verificationReference: "Original recording / timestamp 12:00",
      verifiedAt: null
    };

    expect(canLaunchCompetition(incomplete)).toBe(false);
  });
});
