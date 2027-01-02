import { describe, expect, it } from "vitest";

import { actionKey, activeLogFilters, changesOf, groupOf, parseLogFilters } from "./rules";

describe("logi: grupy i klucze", () => {
  it("przypisuje akcje do grup", () => {
    expect(groupOf("boosters.confirm")).toBe("boosters");
    expect(groupOf("entries.approve")).toBe("entries");
    expect(groupOf("role.grant")).toBe("roles");
    expect(groupOf("seasons.update")).toBe("leagues");
    expect(groupOf("cos.innego")).toBeNull();
  });

  it("klucz tekstu bez kropek", () => {
    expect(actionKey("cards.import.apply")).toBe("cards_import_apply");
  });
});

describe("logi: filtry z adresu", () => {
  it("odrzuca złe daty, grupy i strony", () => {
    const f = parseLogFilters({ from: "2027-02-30", to: "2027-01-02", group: "xyz", page: "-3" });
    expect(f).toMatchObject({ from: null, to: "2027-01-02", group: null, page: 1 });
  });

  it("przyjmuje poprawne wartości i liczy aktywne filtry", () => {
    const f = parseLogFilters({ actor: " Ola ", group: "boosters", page: "3", q: "zaległy" });
    expect(f).toMatchObject({ actor: "Ola", group: "boosters", page: 3, q: "zaległy" });
    expect(activeLogFilters(f)).toBe(3);
  });
});

describe("logi: zmiany było → jest", () => {
  it("pokazuje tylko zmienione pola", () => {
    expect(changesOf({ name: "A", color: "#fff" }, { name: "B", color: "#fff" })).toEqual([
      { key: "name", before: "A", after: "B" },
    ]);
  });

  it("nowy wpis: wszystkie pola po stronie „jest”", () => {
    expect(changesOf(null, { reason: "test", qty: 2 })).toEqual([
      { key: "reason", before: undefined, after: "test" },
      { key: "qty", before: undefined, after: 2 },
    ]);
  });
});
