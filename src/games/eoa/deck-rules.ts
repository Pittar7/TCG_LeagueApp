// Zasady talii Echoes of Astra według oficjalnych wytycznych turniejowych.
// Constructed: 50–100 kart, maks. 3 kopie jednej nazwy, maks. 2 kolory (Neutral się nie liczy),
// sideboard do 10 kart. Sealed: min. 40 kart, bez limitu kopii i kolorów, pula z min. 5 boosterów.
//
// Limit kopii i kolorów liczymy dla talii głównej i sideboardu razem,
// bo karta z sideboardu może w każdej chwili wejść do talii.

import type { Deck, DeckEntry, DeckFormat, DeckIssue } from "../types";
import { COLORS } from "./catalog";

export const FORMATS = [
  {
    id: "constructed",
    mainMin: 50,
    mainMax: 100,
    maxCopiesPerName: 3,
    maxColors: 2,
    sideboardMax: 10,
  },
  { id: "sealed", mainMin: 40, poolMinBoosters: 5 },
] as const satisfies readonly DeckFormat[];

const COLORS_OUTSIDE_LIMIT = new Set<string>(
  COLORS.filter((c) => !c.countsTowardLimit).map((c) => c.value),
);

function total(entries: readonly DeckEntry[]): number {
  return entries.reduce((sum, e) => sum + e.count, 0);
}

export function validateDeck(
  deck: Deck,
  formatId: string,
  colorOf: (name: string) => string | undefined,
): DeckIssue[] {
  const format: DeckFormat | undefined = FORMATS.find((f) => f.id === formatId);
  if (!format) throw new Error(`Nieznany format EoA: ${formatId}`);

  const issues: DeckIssue[] = [];
  const all = [...deck.main, ...deck.sideboard];

  // Liczby kopii muszą być dodatnimi liczbami całkowitymi.
  for (const entry of all) {
    if (!Number.isInteger(entry.count) || entry.count < 1) {
      issues.push({ code: "invalid-count", name: entry.name, count: entry.count });
    }
  }

  const mainCount = total(deck.main);
  if (mainCount < format.mainMin) {
    issues.push({ code: "main-too-small", min: format.mainMin, actual: mainCount });
  }
  if (format.mainMax !== undefined && mainCount > format.mainMax) {
    issues.push({ code: "main-too-large", max: format.mainMax, actual: mainCount });
  }

  const sideboardCount = total(deck.sideboard);
  if (format.sideboardMax !== undefined && sideboardCount > format.sideboardMax) {
    issues.push({ code: "sideboard-too-large", max: format.sideboardMax, actual: sideboardCount });
  }

  // Kopie jednej nazwy w talii i sideboardzie razem.
  const copies = new Map<string, number>();
  for (const entry of all) copies.set(entry.name, (copies.get(entry.name) ?? 0) + entry.count);

  if (format.maxCopiesPerName !== undefined) {
    for (const [name, count] of copies) {
      if (count > format.maxCopiesPerName) {
        issues.push({ code: "too-many-copies", name, max: format.maxCopiesPerName, actual: count });
      }
    }
  }

  // Karty spoza bazy i kolory.
  const colors = new Set<string>();
  for (const name of copies.keys()) {
    const color = colorOf(name);
    if (color === undefined) issues.push({ code: "unknown-card", name });
    else if (!COLORS_OUTSIDE_LIMIT.has(color)) colors.add(color);
  }
  if (format.maxColors !== undefined && colors.size > format.maxColors) {
    issues.push({ code: "too-many-colors", max: format.maxColors, colors: [...colors].sort() });
  }

  return issues;
}
