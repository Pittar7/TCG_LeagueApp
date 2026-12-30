import { describe, expect, it } from "vitest";
import { compareDeck, deckTotals } from "./compare";

describe("compareDeck", () => {
  const owned = new Map([
    ["A", 3],
    ["B", 1],
    ["C", 5],
  ]);
  const result = compareDeck(
    [
      { name: "B", main: 3, sideboard: 0 },
      { name: "A", main: 2, sideboard: 1 },
      { name: "C", main: 3, sideboard: 0 },
      { name: "D", main: 2, sideboard: 1 },
    ],
    owned,
  );

  it("liczy talię główną i sideboard razem", () => {
    expect(result.rows.map((r) => [r.name, r.owned, r.needed, r.inSideboard])).toEqual([
      ["A", 3, 3, true],
      ["B", 1, 3, false],
      ["C", 5, 3, false],
      ["D", 0, 3, true],
    ]);
  });

  it("braki od największego, suma braków", () => {
    expect(result.missingRows.map((r) => [r.name, r.missing])).toEqual([
      ["D", 3],
      ["B", 2],
    ]);
    expect(result.missingTotal).toBe(5);
  });

  it("talia bez braków", () => {
    expect(compareDeck([{ name: "A", main: 3, sideboard: 0 }], owned).missingTotal).toBe(0);
  });
});

describe("deckTotals", () => {
  it("osobno talia główna i sideboard", () => {
    expect(
      deckTotals([
        { name: "A", main: 3, sideboard: 2 },
        { name: "B", main: 2, sideboard: 0 },
      ]),
    ).toEqual({
      main: 5,
      sideboard: 2,
    });
  });
});
