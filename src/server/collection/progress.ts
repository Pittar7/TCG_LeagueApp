// Postęp kolekcji: czysta logika bez bazy, z testami (specyfikacja 12.28).
// Karty liczą się po nazwie. Liczone są tylko dodatki dozwolone w sezonie.

export type CollectionCard = {
  name: string;
  colors: string[];
  rarity: string;
  /** Dodatki dozwolone w sezonie, w których karta ma wydania. */
  setCodes: string[];
  /** Ile sztuk ma gracz (0: brakująca). */
  count: number;
};

export type Ratio = { owned: number; total: number };

export type Progress = {
  unique: Ratio;
  playsets: Ratio;
  /** Te same liczby tylko dla wybranych kolorów (null, gdy nie wybrano żadnego). */
  myColors: { unique: Ratio; playsets: Ratio } | null;
  perSet: { code: string; unique: Ratio; playsets: Ratio }[];
  perRarity: { rarity: string; unique: Ratio }[];
  /** Wszystkie sztuki w kolekcji (z powtórzeniami). */
  copies: number;
};

function ratios(cards: readonly CollectionCard[], playset: number) {
  return {
    unique: { owned: cards.filter((c) => c.count > 0).length, total: cards.length },
    playsets: { owned: cards.filter((c) => c.count >= playset).length, total: cards.length },
  };
}

export function computeProgress(
  cards: readonly CollectionCard[],
  playset: number,
  options: {
    myColors: readonly string[];
    setOrder: readonly string[];
    rarityOrder: readonly string[];
  },
): Progress {
  const colorCards = cards.filter((c) =>
    c.colors.some((color) => options.myColors.includes(color)),
  );
  return {
    ...ratios(cards, playset),
    myColors: options.myColors.length > 0 ? ratios(colorCards, playset) : null,
    perSet: options.setOrder
      .map((code) => ({
        code,
        ...ratios(
          cards.filter((c) => c.setCodes.includes(code)),
          playset,
        ),
      }))
      .filter((s) => s.unique.total > 0),
    perRarity: options.rarityOrder
      .map((rarity) => ({
        rarity,
        unique: ratios(
          cards.filter((c) => c.rarity === rarity),
          playset,
        ).unique,
      }))
      .filter((r) => r.unique.total > 0),
    copies: cards.reduce((sum, c) => sum + c.count, 0),
  };
}

export const OWN_FILTERS = ["all", "owned", "full", "partial", "missing"] as const;
export type OwnFilter = (typeof OWN_FILTERS)[number];

/** Filtr posiadania: wszystkie, posiadane, pełne zestawy, niepełne (1..playset-1), brakujące. */
export function matchesOwn(count: number, filter: OwnFilter, playset: number): boolean {
  switch (filter) {
    case "owned":
      return count > 0;
    case "full":
      return count >= playset;
    case "partial":
      return count > 0 && count < playset;
    case "missing":
      return count === 0;
    default:
      return true;
  }
}

/** Stan licznika „2/3” na karcie: brak, niepełny, pełny zestaw albo nadmiar. */
export function playsetState(
  count: number,
  playset: number,
): "missing" | "partial" | "full" | "extra" {
  if (count === 0) return "missing";
  if (count < playset) return "partial";
  return count === playset ? "full" : "extra";
}

/**
 * Domyślne „moje kolory”: kolory kart talii startowej, które liczą się do limitu kolorów
 * (w EoA bez Neutral), w kolejności z modułu gry.
 */
export function defaultMyColors(
  starterColors: readonly string[][],
  gameColors: readonly { value: string; countsTowardLimit: boolean }[],
): string[] {
  const used = new Set(starterColors.flat());
  return gameColors.filter((c) => c.countsTowardLimit && used.has(c.value)).map((c) => c.value);
}

/** Lista do eksportu w formacie deckbuilderów: „3x Nazwa”, posortowana po nazwie. */
export function exportText(cards: readonly { name: string; count: number }[]): string {
  return cards
    .filter((c) => c.count > 0)
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((c) => `${c.count}x ${c.name}`)
    .join("\n");
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV do Excela (średnik jako separator, jak w polskim Excelu). */
export function exportCsv(
  cards: readonly {
    name: string;
    count: number;
    colors: string[];
    cardType: string;
    rarity: string;
  }[],
  headers: readonly string[],
): string {
  const rows = cards
    .filter((c) => c.count > 0)
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((c) =>
      [c.name, c.count, c.colors.join(", "), c.cardType, c.rarity].map(csvCell).join(";"),
    );
  return [headers.map(csvCell).join(";"), ...rows].join("\r\n");
}
