import { describe, expect, it } from "vitest";
import { defaultPrinting, type PrintingForChoice } from "./printings";

const p = (key: string, extra: Partial<PrintingForChoice> = {}): PrintingForChoice => ({
  key,
  finish: "standard",
  variant: "normal",
  printNumber: "IMP001",
  status: "active",
  setReleaseDate: "2026-08-30",
  ...extra,
});

describe("defaultPrinting", () => {
  it("zwykłe wydanie przed foilem i wariantami specjalnymi", () => {
    const list = [p("foil", { finish: "foil" }), p("frame", { variant: "framebreak" }), p("std")];
    expect(defaultPrinting(list)?.key).toBe("std");
  });

  it("karta tylko w foilu: foil normal przed foil framebreak", () => {
    const list = [p("fb", { finish: "foil", variant: "framebreak" }), p("fn", { finish: "foil" })];
    expect(defaultPrinting(list)?.key).toBe("fn");
  });

  it("wcześniejszy dodatek przed późniejszym, aktywne przed brakującymi", () => {
    const list = [
      p("late", { setReleaseDate: "2026-10-20" }),
      p("early"),
      p("gone", { status: "missing", setReleaseDate: "2026-01-01" }),
    ];
    expect(defaultPrinting(list)?.key).toBe("early");
  });

  it("brak wydań", () => {
    expect(defaultPrinting([])).toBeUndefined();
  });
});
