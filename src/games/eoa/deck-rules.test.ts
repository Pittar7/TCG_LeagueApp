import { describe, expect, it } from "vitest";
import type { DeckEntry } from "../types";
import { validateDeck } from "./deck-rules";

// Proste karty testowe: nazwa mówi, jakiego jest koloru.
const colorOf = (name: string) => {
  const color = name.split(" ")[0];
  return ["Lux", "Nox", "Solara", "Caelum", "Terra", "Neutral"].includes(color) ? color : undefined;
};

/** Talia z `cards` różnych kart po `copies` sztuk, w danym kolorze. */
function cards(color: string, count: number, copies = 1): DeckEntry[] {
  return Array.from({ length: count }, (_, i) => ({ name: `${color} ${i + 1}`, count: copies }));
}

describe("constructed", () => {
  const check = (main: DeckEntry[], sideboard: DeckEntry[] = []) =>
    validateDeck({ main, sideboard }, "constructed", colorOf);

  it("przyjmuje poprawną talię 50 kart w dwóch kolorach z kartami neutralnymi", () => {
    const main = [...cards("Lux", 8, 3), ...cards("Nox", 8, 3), ...cards("Neutral", 2, 1)];
    expect(check(main)).toEqual([]);
  });

  it("odrzuca 49 kart i przyjmuje 100", () => {
    expect(check(cards("Lux", 49))).toEqual([{ code: "main-too-small", min: 50, actual: 49 }]);
    expect(check(cards("Lux", 100))).toEqual([]);
  });

  it("odrzuca 101 kart", () => {
    expect(check(cards("Lux", 101))).toEqual([{ code: "main-too-large", max: 100, actual: 101 }]);
  });

  it("odrzuca 4 kopie, licząc razem z sideboardem", () => {
    const main = [...cards("Lux", 47), { name: "Lux X", count: 3 }];
    expect(check(main)).toEqual([]);
    expect(check(main, [{ name: "Lux X", count: 1 }])).toEqual([
      { code: "too-many-copies", name: "Lux X", max: 3, actual: 4 },
    ]);
  });

  it("odrzuca trzeci kolor, a Neutral się nie liczy", () => {
    const main = [...cards("Lux", 20), ...cards("Nox", 20), ...cards("Neutral", 10)];
    expect(check(main)).toEqual([]);
    expect(check(main, [{ name: "Terra 1", count: 1 }])).toEqual([
      { code: "too-many-colors", max: 2, colors: ["Lux", "Nox", "Terra"] },
    ]);
  });

  it("odrzuca sideboard powyżej 10 kart", () => {
    expect(check(cards("Lux", 50), cards("Nox", 10))).toEqual([]);
    expect(check(cards("Lux", 50), cards("Nox", 11))).toEqual([
      { code: "sideboard-too-large", max: 10, actual: 11 },
    ]);
  });

  it("zgłasza kartę spoza bazy i błędną liczbę kopii", () => {
    const main = [
      ...cards("Lux", 50),
      { name: "Nieznana", count: 1 },
      { name: "Lux Zero", count: 0 },
    ];
    expect(check(main)).toEqual([
      { code: "invalid-count", name: "Lux Zero", count: 0 },
      { code: "unknown-card", name: "Nieznana" },
    ]);
  });
});

describe("sealed", () => {
  const check = (main: DeckEntry[], sideboard: DeckEntry[] = []) =>
    validateDeck({ main, sideboard }, "sealed", colorOf);

  it("wymaga 40 kart", () => {
    expect(check(cards("Lux", 39))).toEqual([{ code: "main-too-small", min: 40, actual: 39 }]);
    expect(check(cards("Lux", 40))).toEqual([]);
  });

  it("nie ma limitu kopii, kolorów ani sideboardu", () => {
    const main = [
      { name: "Lux 1", count: 10 },
      ...cards("Nox", 10),
      ...cards("Terra", 10),
      ...cards("Solara", 10),
    ];
    expect(check(main, cards("Caelum", 40))).toEqual([]);
  });
});

it("nieznany format to błąd programu", () => {
  expect(() => validateDeck({ main: [], sideboard: [] }, "draft", colorOf)).toThrow();
});
