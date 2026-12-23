import { describe, expect, it } from "vitest";
import { BADGE_IDS } from "@/domain/journeyLog";
import { de } from "@/i18n/messages/de";
import { BADGE_GROUPS, BADGE_META } from "../badgeMeta";

describe("badgeMeta", () => {
  it("ordnet jedes Abzeichen genau einer Gruppe zu", () => {
    const ids = BADGE_GROUPS.flatMap((group) => group.badgeIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(BADGE_IDS.length);
    expect([...ids].sort()).toEqual([...BADGE_IDS].sort());
  });

  it("hat zu jedem Abzeichen und jeder Gruppe Beschriftung und Beschreibung", () => {
    for (const id of BADGE_IDS) {
      expect(de[BADGE_META[id].label]).toBeTruthy();
      expect(de[BADGE_META[id].desc]).toBeTruthy();
    }
    for (const group of BADGE_GROUPS) {
      expect(de[group.label]).toBeTruthy();
    }
  });
});
