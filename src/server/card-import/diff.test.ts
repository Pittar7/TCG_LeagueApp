import { describe, expect, it } from "vitest";
import type { CardCatalog, CatalogCard } from "@/games/types";
import {
  computeChanges,
  fingerprint,
  hasChanges,
  stableStringify,
  summarize,
  type CatalogState,
} from "./diff";

function card(name: string, extra: Partial<CatalogCard> = {}): CatalogCard {
  return {
    name,
    cardType: "Unit",
    colors: ["Lux"],
    rarity: "Common",
    cost: 2,
    rulesText: "",
    rulesPlain: "",
    flavorText: "",
    attributes: { attack: { kind: "value", value: 1 } },
    ...extra,
  };
}

const set = { code: "IMP", name: "Imperion", releaseDate: "2026-08-30", isPublic: true };
const printing = (cardName: string, key: string) => ({
  key,
  cardName,
  setCode: "IMP",
  externalId: key,
  printNumber: key,
  finish: "standard",
  variant: "normal",
  artist: "",
  imageUrl: null,
  imageLargeUrl: null,
  isStarterCard: false,
});

const active = <T>(items: T[]) => items.map((i) => ({ ...i, status: "active" as const }));

const empty: CatalogState = { sets: [], cards: [], printings: [] };

describe("computeChanges", () => {
  it("pusta baza: wszystko jest nowe", () => {
    const incoming: CardCatalog = {
      sets: [set],
      cards: [card("A")],
      printings: [printing("A", "A1")],
    };
    const summary = summarize(computeChanges(empty, incoming));
    expect(summary.cards).toEqual({ added: 1, changed: 0, restored: 0, missing: 0 });
    expect(summary.sets.added).toBe(1);
    expect(summary.printings.added).toBe(1);
  });

  it("te same dane: brak zmian, także przy innej kolejności pól", () => {
    const state: CatalogState = {
      sets: active([set]),
      cards: active([card("A", { attributes: { b: 1, a: 2 } })]),
      printings: active([printing("A", "A1")]),
    };
    const incoming: CardCatalog = {
      sets: [set],
      cards: [card("A", { attributes: { a: 2, b: 1 } })],
      printings: [printing("A", "A1")],
    };
    expect(hasChanges(summarize(computeChanges(state, incoming)))).toBe(false);
  });

  it("zmienione pole: było → będzie", () => {
    const state: CatalogState = { ...empty, cards: active([card("A")]) };
    const changes = computeChanges(state, {
      sets: [],
      cards: [card("A", { cost: 3 })],
      printings: [],
    });
    expect(changes.cards.changed).toEqual([
      {
        key: "A",
        restored: false,
        changes: [{ field: "cost", before: 2, after: 3 }],
        after: card("A", { cost: 3 }),
      },
    ]);
  });

  it("zmiana w attributes jest widoczna", () => {
    const state: CatalogState = { ...empty, cards: active([card("A")]) };
    const changes = computeChanges(state, {
      sets: [],
      cards: [card("A", { attributes: { attack: { kind: "value", value: 2 } } })],
      printings: [],
    });
    expect(changes.cards.changed[0].changes.map((c) => c.field)).toEqual(["attributes"]);
  });

  it("karta zniknęła ze źródła: brakująca, a już brakująca nie jest liczona drugi raz", () => {
    const state: CatalogState = {
      ...empty,
      cards: [...active([card("A")]), { ...card("B"), status: "missing" }],
    };
    const changes = computeChanges(state, { sets: [], cards: [], printings: [] });
    expect(changes.cards.missing).toEqual(["A"]);
  });

  it("brakująca karta wraca: restored, także bez zmian pól", () => {
    const state: CatalogState = { ...empty, cards: [{ ...card("A"), status: "missing" }] };
    const changes = computeChanges(state, { sets: [], cards: [card("A")], printings: [] });
    expect(changes.cards.changed).toEqual([
      { key: "A", restored: true, changes: [], after: card("A") },
    ]);
    expect(summarize(changes).cards).toEqual({ added: 0, changed: 0, restored: 1, missing: 0 });
  });

  it("zmiana nazwy karty to brakująca stara i nowa nowa", () => {
    const state: CatalogState = { ...empty, cards: active([card("Old")]) };
    const changes = computeChanges(state, { sets: [], cards: [card("New")], printings: [] });
    expect(changes.cards.added.map((c) => c.name)).toEqual(["New"]);
    expect(changes.cards.missing).toEqual(["Old"]);
  });

  it("wydanie przeniesione do innej karty: zmiana pola cardName", () => {
    const state: CatalogState = { ...empty, printings: active([printing("A", "X1")]) };
    const changes = computeChanges(state, {
      sets: [],
      cards: [],
      printings: [printing("B", "X1")],
    });
    expect(changes.printings.changed[0].changes).toEqual([
      { field: "cardName", before: "A", after: "B" },
    ]);
  });
});

describe("fingerprint", () => {
  const state: CatalogState = {
    sets: active([set]),
    cards: active([card("B"), card("A")]),
    printings: active([printing("A", "A1")]),
  };

  it("nie zależy od kolejności wierszy", () => {
    const reordered = { ...state, cards: [...state.cards].reverse() };
    expect(fingerprint(reordered)).toBe(fingerprint(state));
  });

  it("zmienia się przy zmianie danych albo statusu", () => {
    const changed = { ...state, cards: [{ ...state.cards[0], cost: 9 }, state.cards[1]] };
    const missing = {
      ...state,
      cards: [{ ...state.cards[0], status: "missing" as const }, state.cards[1]],
    };
    expect(fingerprint(changed)).not.toBe(fingerprint(state));
    expect(fingerprint(missing)).not.toBe(fingerprint(state));
  });
});

describe("stableStringify", () => {
  it("sortuje klucze, zachowuje kolejność tablic i pomija undefined", () => {
    expect(stableStringify({ b: 1, a: [2, 1], c: undefined })).toBe('{"a":[2,1],"b":1}');
  });
});
