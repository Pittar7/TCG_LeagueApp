import { describe, expect, it } from "vitest";

import { cleanEmail, passwordOk, safeNext } from "./rules";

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
