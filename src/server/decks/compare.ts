// Porównanie talii z kolekcją: czysta logika bez bazy, z testami (specyfikacja 12.40).
// Talia główna i sideboard liczą się razem, bo karty z sideboardu też trzeba mieć.

export type DeckLine = { name: string; main: number; sideboard: number };

export type CompareRow = {
  name: string;
  /** Ile sztuk potrzeba (talia główna + sideboard). */
  needed: number;
  owned: number;
  /** Ile brakuje (0, gdy wystarczy). */
  missing: number;
  /** Czy karta jest (także) w sideboardzie. */
  inSideboard: boolean;
};

export type Comparison = {
  rows: CompareRow[];
  missingTotal: number;
  /** Karty, których brakuje, od największego braku. */
  missingRows: CompareRow[];
};

export function compareDeck(
  lines: readonly DeckLine[],
  owned: ReadonlyMap<string, number>,
): Comparison {
  const rows = lines
    .map((l) => {
      const needed = l.main + l.sideboard;
      const have = owned.get(l.name) ?? 0;
      return {
        name: l.name,
        needed,
        owned: have,
        missing: Math.max(0, needed - have),
        inSideboard: l.sideboard > 0,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const missingRows = rows
    .filter((r) => r.missing > 0)
    .sort((a, b) => b.missing - a.missing || a.name.localeCompare(b.name, "en"));
  return { rows, missingRows, missingTotal: missingRows.reduce((s, r) => s + r.missing, 0) };
}

/** Sumy talii do listy: talia główna i sideboard osobno. */
export function deckTotals(lines: readonly DeckLine[]) {
  return {
    main: lines.reduce((s, l) => s + l.main, 0),
    sideboard: lines.reduce((s, l) => s + l.sideboard, 0),
  };
}
