import { describe, expect, it } from "vitest";
import {
  availableStarters,
  currentSeason,
  defaultStarterSelection,
  parseDate,
  policyAllows,
  reasonRequired,
  type StarterOption,
} from "./rules";

const options: StarterOption[] = [
  { id: "o1", kind: "official", archived: false },
  { id: "o2", kind: "official", archived: true },
  { id: "c1", kind: "custom", archived: false },
];

describe("talie startowe w sezonie", () => {
  it("zasada filtruje rodzaje", () => {
    expect(policyAllows("official", "custom")).toBe(false);
    expect(policyAllows("custom", "custom")).toBe(true);
    expect(policyAllows("all", "official")).toBe(true);
  });

  it("dostępne: wybrane, zgodne z zasadą, niezarchiwizowane", () => {
    const selected = new Set(["o1", "o2", "c1"]);
    expect(availableStarters(options, selected, "official").map((s) => s.id)).toEqual(["o1"]);
    expect(availableStarters(options, selected, "all").map((s) => s.id)).toEqual(["o1", "c1"]);
    expect(availableStarters(options, new Set(["c1"]), "official")).toEqual([]);
  });

  it("domyślny wybór: wszystkie zgodne i niezarchiwizowane", () => {
    expect(defaultStarterSelection(options, "all")).toEqual(["o1", "c1"]);
    expect(defaultStarterSelection(options, "custom")).toEqual(["c1"]);
  });
});

describe("reasonRequired", () => {
  it("powód poza szkicem", () => {
    expect(reasonRequired(null)).toBe(false);
    expect(reasonRequired("draft")).toBe(false);
    expect(reasonRequired("active")).toBe(true);
    expect(reasonRequired("finished")).toBe(true);
  });
});

describe("parseDate", () => {
  it("poprawne, puste i złe daty", () => {
    expect(parseDate("2027-01-10")).toBe("2027-01-10");
    expect(parseDate("")).toBeNull();
    expect(parseDate("2027-02-30")).toBeUndefined();
    expect(parseDate("10.01.2027")).toBeUndefined();
  });
});

describe("currentSeason", () => {
  const s = (
    status: "draft" | "registration" | "active" | "finished",
    startsOn: string | null,
  ) => ({
    status,
    startsOn,
    createdAt: new Date("2027-01-01"),
  });

  it("otwarty sezon ma pierwszeństwo, szkic nigdy", () => {
    expect(currentSeason([s("finished", "2026-01-01"), s("active", "2027-01-01")])?.status).toBe(
      "active",
    );
    expect(currentSeason([s("draft", null)])).toBeNull();
    expect(
      currentSeason([s("finished", "2026-01-01"), s("finished", "2026-06-01")])?.startsOn,
    ).toBe("2026-06-01");
  });
});
