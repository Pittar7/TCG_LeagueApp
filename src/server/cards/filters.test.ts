import { describe, expect, it } from "vitest";
import { getGame } from "@/games/registry";
import {
  activeFilterCount,
  filterCards,
  filtersToSearch,
  parseFilters,
  sortCards,
  type CardListItem,
} from "./filters";

const game = getGame("eoa");

function item(name: string, extra: Partial<CardListItem> = {}): CardListItem {
  return {
    slug: name.toLowerCase().replaceAll(" ", "-"),
    name,
    cardType: "Unit",
    colors: ["Lux"],
    rarity: "Common",
    cost: 2,
    rulesPlain: "",
    subtypes: [],
    setCodes: ["IMP"],
    printNumber: "IMP001",
    imageUrl: null,
    ...extra,
  };
}

const cards = [
  item("Aegis Defender", { subtypes: ["Fenrir"], cost: 2, printNumber: "IMP033" }),
  item("Calico", {
    colors: ["Nox"],
    rarity: "Rare",
    cost: 4,
    rulesPlain: "Tactics cost 1 less",
    printNumber: "IMP003",
  }),
  item("Abandon the Lab", {
    cardType: "Tactic",
    colors: ["Caelum"],
    rarity: "Uncommon",
    cost: 3,
    setCodes: ["IMP", "IMPU"],
    printNumber: "IMP087",
  }),
  item("Excavator", { colors: ["Neutral"], cost: 8, printNumber: "IMP159" }),
  item("Akeno", {
    colors: ["Terra"],
    rarity: "Legendary",
    cost: 5,
    setCodes: ["IMPU"],
    printNumber: "IMP127F",
  }),
];

describe("parseFilters", () => {
  it("czyta wartości z adresu, także powtórzone i rozdzielone przecinkiem", () => {
    const f = parseFilters(
      { color: ["Lux", "Nox"], type: "Unit,Tactic", cost: "7+", q: " lab ", sort: "cost" },
      game,
    );
    expect(f).toMatchObject({
      colors: ["Lux", "Nox"],
      types: ["Unit", "Tactic"],
      cost: "7+",
      q: "lab",
      sort: "cost",
      view: "grid",
    });
  });

  it("pomija nieznane wartości", () => {
    const f = parseFilters(
      { color: "Umbra", type: "Spell", cost: "12", sort: "power", view: "list" },
      game,
    );
    expect(f).toMatchObject({ colors: [], types: [], cost: null, sort: "name", view: "grid" });
  });

  it("liczy aktywne filtry bez sortowania i widoku", () => {
    const f = parseFilters({ color: ["Lux", "Nox"], q: "a", sort: "cost", view: "table" }, game);
    expect(activeFilterCount(f)).toBe(3);
  });
});

describe("filterCards", () => {
  const run = (params: Record<string, string | string[]>) =>
    filterCards(cards, parseFilters(params, game)).map((c) => c.name);

  it("szuka w nazwie i tekście, bez względu na wielkość liter", () => {
    expect(run({ q: "AEGIS" })).toEqual(["Aegis Defender"]);
    expect(run({ q: "tactics cost" })).toEqual(["Calico"]);
  });

  it("frakcje i typy działają jako „którakolwiek z zaznaczonych”", () => {
    expect(run({ color: ["Nox", "Terra"] })).toEqual(["Calico", "Akeno"]);
    expect(run({ type: "Tactic" })).toEqual(["Abandon the Lab"]);
  });

  it("koszt dokładny i 7+", () => {
    expect(run({ cost: "3" })).toEqual(["Abandon the Lab"]);
    expect(run({ cost: "7+" })).toEqual(["Excavator"]);
  });

  it("dodatek, podtyp i kilka filtrów naraz", () => {
    expect(run({ set: "IMPU" })).toEqual(["Abandon the Lab", "Akeno"]);
    expect(run({ subtype: "fenrir" })).toEqual(["Aegis Defender"]);
    expect(run({ subtype: ["fenrir", "nieznany"] })).toEqual(["Aegis Defender"]);
    expect(run({ set: "IMPU", rarity: "Legendary" })).toEqual(["Akeno"]);
  });
});

describe("sortCards", () => {
  const names = (sort: Parameters<typeof sortCards>[1]) =>
    sortCards(cards, sort, game).map((c) => c.name);

  it("po nazwie", () => {
    expect(names("name")).toEqual([
      "Abandon the Lab",
      "Aegis Defender",
      "Akeno",
      "Calico",
      "Excavator",
    ]);
  });

  it("rzadkość według ważności, nie alfabetycznie", () => {
    expect(names("rarity")).toEqual([
      "Aegis Defender",
      "Excavator",
      "Abandon the Lab",
      "Calico",
      "Akeno",
    ]);
  });

  it("frakcja według kolejności z modułu gry", () => {
    expect(names("color")).toEqual([
      "Aegis Defender",
      "Calico",
      "Abandon the Lab",
      "Akeno",
      "Excavator",
    ]);
  });

  it("numer z uwzględnieniem liczb", () => {
    expect(names("number")).toEqual([
      "Calico",
      "Aegis Defender",
      "Abandon the Lab",
      "Akeno",
      "Excavator",
    ]);
  });

  it("koszt, a przy równym koszcie nazwa", () => {
    expect(names("cost")).toEqual([
      "Aegis Defender",
      "Abandon the Lab",
      "Calico",
      "Akeno",
      "Excavator",
    ]);
  });
});

describe("filtersToSearch", () => {
  it("pomija puste i domyślne wartości", () => {
    const f = parseFilters({ color: "Lux", sort: "name", view: "grid" }, game);
    expect(filtersToSearch(f)).toBe("?color=Lux");
    expect(filtersToSearch(f, { view: "table" })).toBe("?color=Lux&view=table");
    expect(filtersToSearch(parseFilters({}, game))).toBe("");
  });
});
