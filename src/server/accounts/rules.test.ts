import { describe, expect, it } from "vitest";

import { blockingEntries, cleanEmail, passwordOk, safeNext } from "./rules";

describe("rejestracja i logowanie", () => {
  it("e-mail", () => {
    expect(cleanEmail("  Ola@Example.PL ")).toBe("ola@example.pl");
    expect(cleanEmail("ola@")).toBeNull();
    expect(cleanEmail("ola example@x.pl")).toBeNull();
  });

  it("hasło 8–72 znaki", () => {
    expect(passwordOk("1234567")).toBe(false);
    expect(passwordOk("12345678")).toBe(true);
    expect(passwordOk("x".repeat(73))).toBe(false);
  });

  it("powrót tylko w obrębie aplikacji", () => {
    expect(safeNext("/cards/boosters")).toBe("/cards/boosters");
    expect(safeNext("https://zly.pl")).toBe("/account");
    expect(safeNext("//zly.pl")).toBe("/account");
    expect(safeNext("/\\zly.pl")).toBe("/account");
    expect(safeNext(null)).toBe("/account");
  });
});

describe("limit zmian raz na sezon", () => {
  const season = (name: string, enteredAt: string) => ({
    seasonName: name,
    leagueName: "Liga EoA",
    enteredAt: new Date(enteredAt),
  });

  it("bez wcześniejszej zmiany albo bez trwającego sezonu: można", () => {
    expect(blockingEntries(null, [season("S1", "2027-01-01")])).toEqual([]);
    expect(blockingEntries(new Date("2027-01-05"), [])).toEqual([]);
  });

  it("zmiana po zgłoszeniu do trwającego sezonu blokuje kolejną", () => {
    const s1 = season("S1", "2027-01-01");
    expect(blockingEntries(new Date("2027-01-05"), [s1])).toEqual([s1]);
    // zmiana razem ze zgłoszeniem (ten sam moment) też się liczy
    expect(blockingEntries(new Date("2027-01-01"), [s1])).toEqual([s1]);
  });

  it("zmiana sprzed zgłoszenia do nowego sezonu nie blokuje", () => {
    expect(blockingEntries(new Date("2026-12-20"), [season("S2", "2027-03-01")])).toEqual([]);
  });

  it("przy kilku sezonach blokują te, w których już była zmiana", () => {
    const a = season("A", "2027-01-01");
    const b = season("B", "2027-02-01");
    expect(blockingEntries(new Date("2027-01-15"), [a, b])).toEqual([a]);
  });
});
