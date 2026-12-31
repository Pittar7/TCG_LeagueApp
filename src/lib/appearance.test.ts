import { describe, expect, it } from "vitest";

import { DEFAULT_APPEARANCE, cleanAppearance, sameAppearance } from "./appearance";

describe("cleanAppearance", () => {
  it("brak danych to ustawienia domyślne", () => {
    expect(cleanAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(cleanAppearance("dark")).toEqual(DEFAULT_APPEARANCE);
  });

  it("przyjmuje poprawne wartości i odrzuca nieznane", () => {
    expect(
      cleanAppearance({
        theme: "dark",
        contrast: "more",
        textSize: "150",
        backgrounds: false,
        x: 1,
      }),
    ).toEqual({ theme: "dark", contrast: "more", textSize: "150", backgrounds: false });
    expect(cleanAppearance({ theme: "pink", textSize: 125, backgrounds: "no" })).toEqual(
      DEFAULT_APPEARANCE,
    );
  });

  it("porównuje ustawienia", () => {
    expect(sameAppearance(DEFAULT_APPEARANCE, { ...DEFAULT_APPEARANCE })).toBe(true);
    expect(sameAppearance(DEFAULT_APPEARANCE, { ...DEFAULT_APPEARANCE, textSize: "125" })).toBe(
      false,
    );
  });
});
