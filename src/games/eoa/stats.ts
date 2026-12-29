// Statystyki kart. API zapisuje braki liczbami ujemnymi:
// -1000 to brak statystyki (taktyki, terytoria), -999 to wartość zmienna opisana w tekście karty.

export const API_STAT_NONE = -1000;
export const API_STAT_VARIABLE = -999;

export type Stat = { kind: "none" } | { kind: "variable" } | { kind: "value"; value: number };

/** Zamienia liczbę z API na statystykę. Inna liczba ujemna to błąd danych. */
export function parseStat(raw: number): Stat {
  if (raw === API_STAT_NONE) return { kind: "none" };
  if (raw === API_STAT_VARIABLE) return { kind: "variable" };
  if (!Number.isInteger(raw) || raw < 0) {
    throw new Error(`Nieznana wartość statystyki: ${raw}`);
  }
  return { kind: "value", value: raw };
}

/** Tekst do wyświetlenia: liczba, „X” dla wartości zmiennej, „–” dla braku. */
export function formatStat(stat: Stat): string {
  switch (stat.kind) {
    case "none":
      return "–";
    case "variable":
      return "X";
    case "value":
      return String(stat.value);
  }
}
