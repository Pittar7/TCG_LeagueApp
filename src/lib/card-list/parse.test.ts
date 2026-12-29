import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCardList, parseLine } from "./parse";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");

describe("parseLine", () => {
  it("rozumie różne zapisy liczby", () => {
    expect(parseLine("3 Guinea Pig")).toMatchObject({ name: "Guinea Pig", count: 3 });
    expect(parseLine("2x Banner Squire")).toMatchObject({ name: "Banner Squire", count: 2 });
    expect(parseLine("2 x Banner Squire")).toMatchObject({ name: "Banner Squire", count: 2 });
    expect(parseLine("Banner Squire x2")).toMatchObject({ name: "Banner Squire", count: 2 });
    expect(parseLine("Banner Squire (2)")).toMatchObject({ name: "Banner Squire", count: 2 });
    expect(parseLine("Banner Squire;2")).toMatchObject({ name: "Banner Squire", count: 2 });
    expect(parseLine('"Banner Squire",2')).toMatchObject({ name: "Banner Squire", count: 2 });
  });

  it("przecinek w nazwie nie jest liczbą", () => {
    expect(parseLine("1x Selena, Voice of Unity")).toMatchObject({
      name: "Selena, Voice of Unity",
      count: 1,
    });
    expect(parseLine("Selena, Voice of Unity")).toMatchObject({
      name: "Selena, Voice of Unity",
      count: 1,
      countGiven: false,
    });
  });

  it("odczytuje numer wydania", () => {
    expect(parseLine("2x Banner Squire (IMP-037)")).toEqual({
      name: "Banner Squire",
      count: 2,
      countGiven: true,
      printing: "IMP-037",
    });
  });
});

describe("parseCardList", () => {
  it("astraset.pro: zwykła lista i lista z wydaniami", () => {
    for (const file of ["astraset-plain.txt", "astraset-printings.txt"]) {
      const list = parseCardList(fixture(file));
      expect(list.problems).toEqual([]);
      expect(list.lines).toHaveLength(27);
      expect(list.lines.every((l) => l.section === "main")).toBe(true);
      expect(list.lines.reduce((s, l) => s + l.count, 0)).toBe(50);
    }
    expect(parseCardList(fixture("astraset-printings.txt")).lines[0].printing).toBe("IMP-037");
  });

  it("astrabook.net: talia główna i sideboard", () => {
    const list = parseCardList(fixture("astrabook.txt"));
    const main = list.lines.filter((l) => l.section === "main");
    const side = list.lines.filter((l) => l.section === "sideboard");
    expect(main.reduce((s, l) => s + l.count, 0)).toBe(50);
    expect(side.map((l) => l.name)).toEqual([
      "Vero, Captain of the Guard",
      "Killing Blow",
      "Eye for an Eye",
    ]);
  });

  it("oficjalny deckbuilder: JSON bez podziału to talia główna", () => {
    const list = parseCardList(fixture("official.json"));
    expect(list.format).toBe("json");
    expect(list.lines).toHaveLength(18);
    expect(list.lines[0]).toMatchObject({ name: "Abandon the Lab", count: 3, section: "main" });
  });

  it("JSON z osobnym sideboardem", () => {
    const list = parseCardList(
      JSON.stringify({ main: [{ name: "A", count: 2 }], sideboard: [{ name: "B", count: 1 }] }),
    );
    expect(list.lines.map((l) => `${l.section}:${l.name}:${l.count}`)).toEqual([
      "main:A:2",
      "sideboard:B:1",
    ]);
  });

  it("nagłówki sekcji w różnych zapisach i komentarze", () => {
    const list = parseCardList("// Main Deck\n2 A\n\n// Sideboard (3)\n1 B\n# notatka\nside:\n1 C");
    expect(list.lines.map((l) => `${l.section}:${l.name}`)).toEqual([
      "main:A",
      "sideboard:B",
      "sideboard:C",
    ]);
  });

  it("zgłasza złą liczbę", () => {
    const list = parseCardList("0 A\n150 B\n2 C");
    expect(list.problems.map((p) => p.code)).toEqual(["invalid-count", "invalid-count"]);
    expect(list.lines.map((l) => l.name)).toEqual(["C"]);
  });
});
