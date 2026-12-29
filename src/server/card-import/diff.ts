// Porównanie kart w bazie z katalogiem ze źródła. Czyste funkcje, bez bazy i sieci.

import { createHash } from "node:crypto";

import type { CardCatalog, CatalogCard, CatalogPrinting, CatalogSet } from "@/games/types";

export type SourceStatus = "active" | "missing";

/** Stan bazy w formacie katalogu, ze statusem każdego wiersza. */
export type CatalogState = {
  sets: (CatalogSet & { status: SourceStatus })[];
  cards: (CatalogCard & { status: SourceStatus })[];
  printings: (CatalogPrinting & { status: SourceStatus })[];
};

export type FieldChange = { field: string; before: unknown; after: unknown };

export type EntityChange<T> = {
  key: string;
  /** Zmienione pola. Może być puste, gdy rekord tylko wraca (restored). */
  changes: FieldChange[];
  /** Rekord miał status "missing" i znów jest w źródle. */
  restored: boolean;
  after: T;
};

export type EntityDiff<T> = {
  added: T[];
  changed: EntityChange<T>[];
  /** Klucze rekordów aktywnych w bazie, których źródło już nie podaje. */
  missing: string[];
};

export type ImportChanges = {
  sets: EntityDiff<CatalogSet>;
  cards: EntityDiff<CatalogCard>;
  printings: EntityDiff<CatalogPrinting>;
};

export type ImportSummary = {
  [K in keyof ImportChanges]: { added: number; changed: number; restored: number; missing: number };
};

/** JSON z kluczami obiektów w stałej kolejności, żeby porównanie nie zależało od kolejności pól. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function diffEntities<T extends object>(
  current: readonly (T & { status: SourceStatus })[],
  incoming: readonly T[],
  keyOf: (item: T) => string,
): EntityDiff<T> {
  const currentByKey = new Map(current.map((item) => [keyOf(item), item]));
  const incomingKeys = new Set<string>();
  const result: EntityDiff<T> = { added: [], changed: [], missing: [] };

  for (const item of incoming) {
    const key = keyOf(item);
    incomingKeys.add(key);
    const existing = currentByKey.get(key);
    if (!existing) {
      result.added.push(item);
      continue;
    }
    const changes: FieldChange[] = [];
    for (const field of Object.keys(item) as (keyof T)[]) {
      const before = existing[field];
      const after = item[field];
      if (stableStringify(before) !== stableStringify(after)) {
        changes.push({ field: String(field), before, after });
      }
    }
    const restored = existing.status === "missing";
    if (changes.length > 0 || restored)
      result.changed.push({ key, changes, restored, after: item });
  }

  for (const [key, item] of currentByKey) {
    if (!incomingKeys.has(key) && item.status === "active") result.missing.push(key);
  }

  result.missing.sort();
  return result;
}

export const setKey = (s: Pick<CatalogSet, "code">) => s.code;
export const cardKey = (c: Pick<CatalogCard, "name">) => c.name;
export const printingKeyOf = (p: Pick<CatalogPrinting, "key">) => p.key;

/** Lista zmian potrzebnych, żeby baza odpowiadała katalogowi ze źródła. */
export function computeChanges(current: CatalogState, incoming: CardCatalog): ImportChanges {
  return {
    sets: diffEntities(current.sets, incoming.sets, setKey),
    cards: diffEntities(current.cards, incoming.cards, cardKey),
    printings: diffEntities(current.printings, incoming.printings, printingKeyOf),
  };
}

export function summarize(changes: ImportChanges): ImportSummary {
  const count = (d: EntityDiff<unknown>) => ({
    added: d.added.length,
    changed: d.changed.filter((c) => c.changes.length > 0).length,
    restored: d.changed.filter((c) => c.restored).length,
    missing: d.missing.length,
  });
  return {
    sets: count(changes.sets),
    cards: count(changes.cards),
    printings: count(changes.printings),
  };
}

export function hasChanges(summary: ImportSummary): boolean {
  return Object.values(summary).some((s) => s.added + s.changed + s.restored + s.missing > 0);
}

/** Odcisk stanu bazy. Inny odcisk przy zapisie oznacza, że ktoś zmienił karty po podglądzie. */
export function fingerprint(state: CatalogState): string {
  const sorted: CatalogState = {
    sets: [...state.sets].sort((a, b) => cmp(setKey(a), setKey(b))),
    cards: [...state.cards].sort((a, b) => cmp(cardKey(a), cardKey(b))),
    printings: [...state.printings].sort((a, b) => cmp(a.key, b.key)),
  };
  return createHash("sha256").update(stableStringify(sorted)).digest("hex");
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Podsumowanie zapisywane w card_imports.summary: liczby zmian i stan źródła. */
export type ImportOverview = {
  counts: ImportSummary;
  /** Ile było w źródle przy imporcie. Brak w importach sprzed 29.12.2026. */
  totals?: { sets: number; cards: number; printings: number };
  /** Dodatki ze źródła (kod i nazwa). Brak w importach sprzed 29.12.2026. */
  sets?: { code: string; name: string }[];
  /** Pominięte zgodnie z ustawieniami admina (reguły skip_set). */
  skipped?: { sets: { code: string; name: string }[]; printings: number; cards: number };
};

export function overviewOf(changes: ImportChanges, catalog: CardCatalog): ImportOverview {
  return {
    counts: summarize(changes),
    totals: {
      sets: catalog.sets.length,
      cards: catalog.cards.length,
      printings: catalog.printings.length,
    },
    sets: catalog.sets.map((s) => ({ code: s.code, name: s.name })),
  };
}

/** Odczyt podsumowania z bazy, także w starym formacie (same liczby zmian). */
export function readOverview(raw: unknown): ImportOverview {
  const value = raw as Partial<ImportOverview> & Partial<ImportSummary>;
  if (value && typeof value === "object" && "counts" in value && value.counts) {
    return value as ImportOverview;
  }
  return { counts: value as ImportSummary };
}
