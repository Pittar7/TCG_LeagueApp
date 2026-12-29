import { describe, expect, it } from "vitest";
import type { CardCatalog } from "@/games/types";
import {
  applyFieldRules,
  hiddenCardNames,
  parseFieldValue,
  skippedSetCodes,
  withoutSkippedSets,
  type ActiveRule,
  type CorrectableCard,
} from "./apply";

const card: CorrectableCard = {
  name: "Caltrops",
  cardType: "Tactic",
  colors: ["Red"],
  rarity: "Common",
  cost: 2,
  rulesText: "Deal {1} damage.",
  rulesPlain: "Deal 1 damage.",
  flavorText: "",
  attributes: { attack: { kind: "none" }, subtypes: [] },
};

const plain = (text: string) => text.replace(/[{}]/g, "");

describe("applyFieldRules", () => {
  it("bez reguł zwraca tę samą kartę", () => {
    const result = applyFieldRules(card, [], plain);
    expect(result.card).toBe(card);
    expect(result.correctedFields).toEqual([]);
  });

  it("nadpisuje pola i cechy gry tylko dla swojej karty", () => {
    const rules: ActiveRule[] = [
      { kind: "card_field", target: "Caltrops", field: "cost", value: 3 },
      {
        kind: "card_field",
        target: "Caltrops",
        field: "attributes.attack",
        value: { kind: "value", value: 1 },
      },
      { kind: "card_field", target: "Other", field: "cost", value: 9 },
    ];
    const result = applyFieldRules(card, rules, plain);
    expect(result.card.cost).toBe(3);
    expect(result.card.attributes.attack).toEqual({ kind: "value", value: 1 });
    expect(result.correctedFields).toEqual(["cost", "attributes.attack"]);
    expect(card.cost).toBe(2);
  });

  it("po poprawce zdolności przelicza tekst do wyszukiwania", () => {
    const rules: ActiveRule[] = [
      { kind: "card_field", target: "Caltrops", field: "rulesText", value: "Deal {2} damage." },
    ];
    expect(applyFieldRules(card, rules, plain).card.rulesPlain).toBe("Deal 2 damage.");
  });
});

describe("hiddenCardNames / skippedSetCodes", () => {
  it("zbiera cele reguł danego rodzaju", () => {
    const rules: ActiveRule[] = [
      { kind: "hide_card", target: "A", field: null, value: null },
      { kind: "skip_set", target: "KS", field: null, value: null },
    ];
    expect([...hiddenCardNames(rules)]).toEqual(["A"]);
    expect([...skippedSetCodes(rules)]).toEqual(["KS"]);
  });
});

describe("withoutSkippedSets", () => {
  const catalog = {
    sets: [
      { code: "IMP", name: "Imperium" },
      { code: "KS", name: "Kickstarter" },
    ],
    cards: [{ name: "Both" }, { name: "OnlyKs" }],
    printings: [
      { cardName: "Both", setCode: "IMP" },
      { cardName: "Both", setCode: "KS" },
      { cardName: "OnlyKs", setCode: "KS" },
    ],
  } as unknown as CardCatalog;

  it("usuwa dodatek, jego wersje i karty bez innych wersji", () => {
    const result = withoutSkippedSets(catalog, new Set(["KS"]));
    expect(result.catalog.sets.map((s) => s.code)).toEqual(["IMP"]);
    expect(result.catalog.printings).toHaveLength(1);
    expect(result.catalog.cards.map((c) => c.name)).toEqual(["Both"]);
    expect(result.skipped).toEqual({ sets: ["KS"], printings: 2, cards: ["OnlyKs"] });
  });

  it("bez pomijanych dodatków nic nie zmienia", () => {
    expect(withoutSkippedSets(catalog, new Set()).catalog).toBe(catalog);
  });
});

describe("parseFieldValue", () => {
  it("liczby i statystyki", () => {
    expect(parseFieldValue({ key: "cost", kind: "integer" }, "4")).toEqual({ ok: true, value: 4 });
    expect(parseFieldValue({ key: "cost", kind: "integer" }, "")).toEqual({
      ok: true,
      value: null,
    });
    expect(parseFieldValue({ key: "cost", kind: "integer" }, "-1").ok).toBe(false);
    expect(parseFieldValue({ key: "a", kind: "stat" }, "x")).toEqual({
      ok: true,
      value: { kind: "variable" },
    });
    expect(parseFieldValue({ key: "a", kind: "stat" }, "")).toEqual({
      ok: true,
      value: { kind: "none" },
    });
    expect(parseFieldValue({ key: "a", kind: "stat" }, "5")).toEqual({
      ok: true,
      value: { kind: "value", value: 5 },
    });
  });

  it("wybór, wielokrotny wybór, lista i tak/nie", () => {
    const choice = { key: "rarity", kind: "choice" as const, options: ["Common", "Rare"] };
    expect(parseFieldValue(choice, "Rare")).toEqual({ ok: true, value: "Rare" });
    expect(parseFieldValue(choice, "Mythic").ok).toBe(false);
    const multi = { key: "colors", kind: "multiChoice" as const, options: ["Red", "Blue"] };
    expect(parseFieldValue(multi, ["Red", "Blue", "Red"])).toEqual({
      ok: true,
      value: ["Blue", "Red"],
    });
    expect(parseFieldValue(multi, []).ok).toBe(false);
    expect(parseFieldValue({ key: "s", kind: "list" }, " Beast, , Elf ")).toEqual({
      ok: true,
      value: ["Beast", "Elf"],
    });
    expect(parseFieldValue({ key: "r", kind: "boolean" }, "true")).toEqual({
      ok: true,
      value: true,
    });
    expect(parseFieldValue({ key: "r", kind: "boolean" }, "maybe").ok).toBe(false);
  });
});
