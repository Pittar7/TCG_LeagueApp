import { describe, expect, it } from "vitest";
import { accentReadable, contrastRatio, isValidSlug, slugify } from "./rules";

describe("slugify", () => {
  it("polskie znaki, spacje i znaki specjalne", () => {
    expect(slugify("Liga EoA")).toBe("liga-eoa");
    expect(slugify("  Łódź: Sklep Żółw & Spółka! ")).toBe("lodz-sklep-zolw-spolka");
    expect(slugify("Sezon #2 — Vespera")).toBe("sezon-2-vespera");
  });

  it("poprawność adresu", () => {
    expect(isValidSlug("liga-eoa")).toBe(true);
    expect(isValidSlug("a")).toBe(false);
    expect(isValidSlug("liga--eoa")).toBe(false);
    expect(isValidSlug("Liga")).toBe(false);
  });
});

describe("kolor sklepu", () => {
  it("kontrast WCAG", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("czytelność w motywach", () => {
    expect(accentReadable("#1f6feb")).toEqual({ light: true, dark: true });
    expect(accentReadable("#ffee58").light).toBe(false);
    expect(accentReadable("#0a1a3a").dark).toBe(false);
  });
});
