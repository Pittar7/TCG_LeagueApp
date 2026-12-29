import { describe, expect, it } from "vitest";
import { parseCardList } from "./parse";
import {
  normalizeName,
  resolveCardList,
  suggestCards,
  totalCount,
  type CardIndex,
} from "./resolve";

const index: CardIndex = {
  cards: [
    { id: "1", name: "Banner Squire" },
    { id: "2", name: "Selena, Voice of Unity" },
    { id: "3", name: "Last Stand" },
    { id: "4", name: "Lucille, Blood Baroness" },
  ],
  printings: { IMP037: "1", IMP150: "3" },
};

describe("resolveCardList", () => {
  it("rozpoznaje nazwy bez względu na wielkość liter i sumuje powtórzenia", () => {
    const result = resolveCardList(
      parseCardList("2 banner squire\n1 Banner Squire\n1 LAST STAND"),
      index,
    );
    expect(result.main).toEqual([
      { cardId: "1", name: "Banner Squire", count: 3 },
      { cardId: "3", name: "Last Stand", count: 1 },
    ]);
    expect(totalCount(result.main)).toBe(4);
  });

  it("po numerze wydania, gdy nazwa się nie zgadza", () => {
    const result = resolveCardList(parseCardList("2x Banner Sqiure (IMP-037)"), index);
    expect(result.main).toEqual([{ cardId: "1", name: "Banner Squire", count: 2 }]);
    expect(result.unknown).toEqual([]);
  });

  it("nierozpoznane z podpowiedziami, sideboard osobno, liczba linii bez ilości", () => {
    const result = resolveCardList(
      parseCardList("Banner Sqire\nSideboard:\n1 selena, voice of unity\n1 Selena"),
      index,
    );
    expect(result.unknown[0].suggestions.map((s) => s.name)).toEqual(["Banner Squire"]);
    expect(result.sideboard).toEqual([{ cardId: "2", name: "Selena, Voice of Unity", count: 1 }]);
    expect(result.withoutCount).toBe(1);
    // Skrócona nazwa nie jest zgadywana: trafia do nierozpoznanych z podpowiedzią.
    expect(result.unknown[1]).toMatchObject({ section: "sideboard", name: "Selena" });
    expect(result.unknown[1].suggestions.map((s) => s.name)).toEqual(["Selena, Voice of Unity"]);
  });
});

describe("normalizeName / suggestCards", () => {
  it("ujednolica apostrofy, spacje i znaki diakrytyczne", () => {
    expect(normalizeName("  Nyx’s   Blade ")).toBe("nyx's blade");
    expect(normalizeName("Élan")).toBe("elan");
  });

  it("podpowiada po początku nazwy z przecinkiem", () => {
    expect(suggestCards("Lucile", index.cards).map((c) => c.name)).toEqual([
      "Lucille, Blood Baroness",
    ]);
  });
});
