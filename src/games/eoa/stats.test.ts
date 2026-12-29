import { describe, expect, it } from "vitest";
import { formatStat, parseStat } from "./stats";

describe("parseStat", () => {
  it("zamienia -1000 na brak statystyki", () => {
    expect(parseStat(-1000)).toEqual({ kind: "none" });
  });

  it("zamienia -999 na wartość zmienną", () => {
    expect(parseStat(-999)).toEqual({ kind: "variable" });
  });

  it("zostawia zwykłe liczby, także zero", () => {
    expect(parseStat(0)).toEqual({ kind: "value", value: 0 });
    expect(parseStat(7)).toEqual({ kind: "value", value: 7 });
  });

  it("odrzuca nieznane wartości ujemne i ułamki", () => {
    expect(() => parseStat(-5)).toThrow();
    expect(() => parseStat(1.5)).toThrow();
  });
});

describe("formatStat", () => {
  it("pokazuje kreskę, X albo liczbę", () => {
    expect(formatStat({ kind: "none" })).toBe("–");
    expect(formatStat({ kind: "variable" })).toBe("X");
    expect(formatStat({ kind: "value", value: 3 })).toBe("3");
  });
});
