import { describe, expect, it } from "vitest";
import {
  computeProgress,
  defaultMyColors,
  exportCsv,
  exportText,
  matchesOwn,
  playsetState,
  type CollectionCard,
} from "./progress";

const card = (name: string, count: number, over: Partial<CollectionCard> = {}): CollectionCard => ({
  name,
  count,
  colors: ["Lux"],
  rarity: "Common",
  setCodes: ["IMP"],
  ...over,
});

describe("computeProgress", () => {
  const cards = [
    card("A", 3),
    card("B", 1, { colors: ["Nox"], rarity: "Rare" }),
    card("C", 0, { colors: ["Nox"], setCodes: ["IMP", "KS"] }),
    card("D", 5, { setCodes: ["KS"] }),
  ];
  const p = computeProgress(cards, 3, {
    myColors: ["Nox"],
    setOrder: ["IMP", "IMPU", "KS"],
    rarityOrder: ["Common", "Uncommon", "Rare"],
  });

  it("unikalne karty i pełne zestawy", () => {
    expect(p.unique).toEqual({ owned: 3, total: 4 });
    expect(p.playsets).toEqual({ owned: 2, total: 4 });
    expect(p.copies).toBe(9);
  });

  it("moje kolory", () => {
    expect(p.myColors).toEqual({
      unique: { owned: 1, total: 2 },
      playsets: { owned: 0, total: 2 },
    });
  });

  it("osobno dla dodatków (bez pustych) i rzadkości", () => {
    expect(p.perSet.map((s) => [s.code, s.unique.owned, s.unique.total])).toEqual([
      ["IMP", 2, 3],
      ["KS", 1, 2],
    ]);
    expect(p.perRarity).toEqual([
      { rarity: "Common", unique: { owned: 2, total: 3 } },
      { rarity: "Rare", unique: { owned: 1, total: 1 } },
    ]);
  });

  it("bez wybranych kolorów", () => {
    expect(
      computeProgress(cards, 3, { myColors: [], setOrder: [], rarityOrder: [] }).myColors,
    ).toBeNull();
  });
});

describe("filtr posiadania i licznik", () => {
  it("matchesOwn", () => {
    expect([0, 1, 3, 5].filter((c) => matchesOwn(c, "owned", 3))).toEqual([1, 3, 5]);
    expect([0, 1, 3, 5].filter((c) => matchesOwn(c, "full", 3))).toEqual([3, 5]);
    expect([0, 1, 2, 3].filter((c) => matchesOwn(c, "partial", 3))).toEqual([1, 2]);
    expect([0, 1].filter((c) => matchesOwn(c, "missing", 3))).toEqual([0]);
  });

  it("playsetState", () => {
    expect([0, 2, 3, 5].map((c) => playsetState(c, 3))).toEqual([
      "missing",
      "partial",
      "full",
      "extra",
    ]);
  });
});

describe("defaultMyColors", () => {
  it("kolory startera bez Neutral, w kolejności gry", () => {
    const colors = [
      { value: "Lux", countsTowardLimit: true },
      { value: "Terra", countsTowardLimit: true },
      { value: "Neutral", countsTowardLimit: false },
    ];
    expect(defaultMyColors([["Terra"], ["Neutral"], ["Lux", "Terra"]], colors)).toEqual([
      "Lux",
      "Terra",
    ]);
  });
});

describe("eksport", () => {
  it("tekst w formacie deckbuilderów", () => {
    expect(
      exportText([
        { name: "B", count: 2 },
        { name: "A", count: 1 },
        { name: "C", count: 0 },
      ]),
    ).toBe("1x A\n2x B");
  });

  it("CSV ze średnikiem i cudzysłowem przy przecinku w nazwie", () => {
    const csv = exportCsv(
      [{ name: 'Selena; "Voice"', count: 1, colors: ["Lux"], cardType: "Unit", rarity: "Rare" }],
      ["Karta", "Liczba", "Frakcja", "Typ", "Rzadkość"],
    );
    expect(csv).toBe('Karta;Liczba;Frakcja;Typ;Rzadkość\r\n"Selena; ""Voice""";1;Lux;Unit;Rare');
  });
});
