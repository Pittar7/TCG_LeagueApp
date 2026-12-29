import { describe, expect, it } from "vitest";
import { findGame, getGame, listGames } from "./registry";

describe("rejestr gier", () => {
  it("zna Echoes of Astra", () => {
    const game = getGame("eoa");
    expect(game.name).toBe("Echoes of Astra");
    expect(game.boosterSize).toEqual({ min: 12, max: 12 });
    expect(game.starterSize).toBe(50);
    expect(game.formats.map((f) => f.id)).toEqual(["constructed", "sealed"]);
  });

  it("nie zna innych gier", () => {
    expect(findGame("mtg")).toBeUndefined();
    expect(() => getGame("mtg")).toThrow();
  });

  it("każda gra ma kolor dla każdego koloru z listy i link do zasad", () => {
    for (const game of listGames()) {
      expect(game.rulesUrl).toMatch(/^https:\/\//);
      for (const color of game.colors) expect(color.cssVar).toMatch(/^--color-/);
    }
  });
});
