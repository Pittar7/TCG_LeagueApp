// Filtry i sortowanie Bazy kart. Czyste funkcje: czytanie filtrów z adresu strony
// i filtrowanie listy kart. Działają tak samo dla każdej gry, a znane wartości
// (kolory, typy, rzadkości) bierzemy z modułu gry.

import type { GameModule } from "@/games/types";

export const SORTS = ["name", "cost", "rarity", "color", "number"] as const;
export type Sort = (typeof SORTS)[number];

export const VIEWS = ["grid", "table"] as const;
export type View = (typeof VIEWS)[number];

export type CardFilters = {
  q: string;
  colors: string[];
  types: string[];
  rarities: string[];
  /** Koszt dokładny; "7+" oznacza 7 i więcej. */
  cost: string | null;
  set: string | null;
  /** Podtypy (którykolwiek z zaznaczonych), bez względu na wielkość liter. */
  subtypes: string[];
  sort: Sort;
  view: View;
};

/** Karta na liście Bazy kart. */
export type CardListItem = {
  slug: string;
  name: string;
  cardType: string;
  colors: string[];
  rarity: string;
  cost: number | null;
  rulesPlain: string;
  subtypes: string[];
  /** Kody dodatków, w których karta ma wydania. */
  setCodes: string[];
  /** Numer domyślnego wydania, do sortowania po numerze. */
  printNumber: string | null;
  imageUrl: string | null;
};

export const HIGH_COST = 7;

type Params = Record<string, string | string[] | undefined>;

function all(params: Params, key: string): string[] {
  const value = params[key];
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).flatMap((v) => v.split(",")).filter(Boolean);
}

function one(params: Params, key: string): string | null {
  return all(params, key)[0] ?? null;
}

/** Czyta filtry z adresu. Nieznane wartości są pomijane, więc ręcznie zmieniony adres niczego nie psuje. */
export function parseFilters(params: Params, game: GameModule): CardFilters {
  const knownColors = new Set(game.colors.map((c) => c.value));
  const knownTypes = new Set(game.cardTypes);
  const knownRarities = new Set(game.rarities);
  const sort = one(params, "sort");
  const view = one(params, "view");
  const cost = one(params, "cost");

  return {
    q: (one(params, "q") ?? "").trim().slice(0, 100),
    colors: all(params, "color").filter((c) => knownColors.has(c)),
    types: all(params, "type").filter((t) => knownTypes.has(t)),
    rarities: all(params, "rarity").filter((r) => knownRarities.has(r)),
    cost: cost && (/^\d$/.test(cost) || cost === `${HIGH_COST}+`) ? cost : null,
    set: one(params, "set"),
    subtypes: all(params, "subtype")
      .map((s) => s.trim().slice(0, 50))
      .filter(Boolean)
      .slice(0, 30),
    sort: SORTS.includes(sort as Sort) ? (sort as Sort) : "name",
    view: VIEWS.includes(view as View) ? (view as View) : "grid",
  };
}

/** Ile filtrów zawęża wynik (do licznika „Filtry (2)”). Sortowanie i widok się nie liczą. */
export function activeFilterCount(f: CardFilters): number {
  return (
    (f.q ? 1 : 0) +
    f.colors.length +
    f.types.length +
    f.rarities.length +
    (f.cost ? 1 : 0) +
    (f.set ? 1 : 0) +
    f.subtypes.length
  );
}

/** Adres z filtrami. Puste i domyślne wartości są pomijane, żeby adres był krótki. */
export function filtersToSearch(f: CardFilters, changes: Partial<CardFilters> = {}): string {
  const merged = { ...f, ...changes };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  for (const c of merged.colors) params.append("color", c);
  for (const t of merged.types) params.append("type", t);
  for (const r of merged.rarities) params.append("rarity", r);
  if (merged.cost) params.set("cost", merged.cost);
  if (merged.set) params.set("set", merged.set);
  for (const s of merged.subtypes) params.append("subtype", s);
  if (merged.sort !== "name") params.set("sort", merged.sort);
  if (merged.view !== "grid") params.set("view", merged.view);
  const search = params.toString();
  return search ? `?${search}` : "";
}

function normalize(text: string): string {
  return text
    .toLocaleLowerCase("en")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function matchesCost(cost: number | null, filter: string | null): boolean {
  if (!filter) return true;
  if (cost === null) return false;
  return filter === `${HIGH_COST}+` ? cost >= HIGH_COST : cost === Number(filter);
}

export function filterCards(cards: readonly CardListItem[], f: CardFilters): CardListItem[] {
  const q = normalize(f.q);
  const subtypes = f.subtypes.map(normalize);
  return cards.filter(
    (c) =>
      (!q || normalize(c.name).includes(q) || normalize(c.rulesPlain).includes(q)) &&
      (f.colors.length === 0 || c.colors.some((color) => f.colors.includes(color))) &&
      (f.types.length === 0 || f.types.includes(c.cardType)) &&
      (f.rarities.length === 0 || f.rarities.includes(c.rarity)) &&
      matchesCost(c.cost, f.cost) &&
      (!f.set || c.setCodes.includes(f.set)) &&
      (subtypes.length === 0 || c.subtypes.some((s) => subtypes.includes(normalize(s)))),
  );
}

/**
 * Sortowanie. Rzadkość i kolor według kolejności z modułu gry, nie alfabetycznie.
 * Przy równych wartościach decyduje nazwa, więc kolejność jest zawsze ta sama.
 */
export function sortCards(
  cards: readonly CardListItem[],
  sort: Sort,
  game: GameModule,
): CardListItem[] {
  const rarityRank = new Map(game.rarities.map((r, i) => [r, i]));
  const colorRank = new Map(game.colors.map((c, i) => [c.value, i]));
  const byName = (a: CardListItem, b: CardListItem) => a.name.localeCompare(b.name, "en");
  const rank = (map: Map<string, number>, value: string | undefined) =>
    value === undefined ? Number.MAX_SAFE_INTEGER : (map.get(value) ?? Number.MAX_SAFE_INTEGER);

  const compare: Record<Sort, (a: CardListItem, b: CardListItem) => number> = {
    name: byName,
    cost: (a, b) => (a.cost ?? Number.MAX_SAFE_INTEGER) - (b.cost ?? Number.MAX_SAFE_INTEGER),
    rarity: (a, b) => rank(rarityRank, a.rarity) - rank(rarityRank, b.rarity),
    color: (a, b) => rank(colorRank, a.colors[0]) - rank(colorRank, b.colors[0]),
    number: (a, b) =>
      (a.printNumber ?? "~").localeCompare(b.printNumber ?? "~", "en", { numeric: true }),
  };

  return [...cards].sort((a, b) => compare[sort](a, b) || byName(a, b));
}
