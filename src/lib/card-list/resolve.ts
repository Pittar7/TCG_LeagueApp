// Rozpoznanie kart z wklejonej listy: po nazwie, a gdy się nie uda, po numerze wydania.
// Nierozpoznane dostają podpowiedzi „czy chodzi o…”. Powtórzenia są sumowane.

import type { ParsedLine, ParsedList, Section } from "./parse";

export type CardRef = { id: string; name: string };

export type CardIndex = {
  cards: readonly CardRef[];
  /** Numer wydania (np. "IMP037") → id karty. */
  printings: Readonly<Record<string, string>>;
};

export type ResolvedEntry = { cardId: string; name: string; count: number };

export type UnknownLine = {
  section: Section;
  name: string;
  count: number;
  line: number;
  suggestions: CardRef[];
};

export type ResolvedList = {
  main: ResolvedEntry[];
  sideboard: ResolvedEntry[];
  unknown: UnknownLine[];
  /** Linie bez podanej liczby (przyjęto 1). */
  withoutCount: number;
};

/** Nazwa do porównań: małe litery, bez znaków diakrytycznych, jednolite apostrofy i spacje. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Numer wydania bez myślnika, wielkimi literami: "imp-037" → "IMP037". */
export function normalizePrinting(code: string): string {
  return code.replace(/[^a-z0-9]/gi, "").toUpperCase();
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

/** Do trzech najbardziej podobnych nazw. */
export function suggestCards(name: string, cards: readonly CardRef[], limit = 3): CardRef[] {
  const wanted = normalizeName(name);
  if (!wanted) return [];
  const maxDistance = Math.max(2, Math.floor(wanted.length * 0.3));
  return cards
    .map((card) => {
      const candidate = normalizeName(card.name);
      const contains =
        wanted.length >= 4 && (candidate.includes(wanted) || wanted.includes(candidate));
      // Pierwsza część nazwy, np. "Selena" z "Selena, Voice of Unity".
      const head = candidate.split(",")[0];
      const score = Math.min(distance(wanted, candidate), distance(wanted, head) + 1);
      return { card, score: contains ? Math.min(score, 1) : score };
    })
    .filter((s) => s.score <= maxDistance)
    .sort((a, b) => a.score - b.score || a.card.name.localeCompare(b.card.name))
    .slice(0, limit)
    .map((s) => s.card);
}

export function resolveCardList(parsed: ParsedList, index: CardIndex): ResolvedList {
  const byName = new Map(index.cards.map((card) => [normalizeName(card.name), card]));
  const byId = new Map(index.cards.map((card) => [card.id, card]));
  const totals: Record<Section, Map<string, ResolvedEntry>> = {
    main: new Map(),
    sideboard: new Map(),
  };
  const unknown: UnknownLine[] = [];

  const find = (line: ParsedLine): CardRef | undefined => {
    const named = byName.get(normalizeName(line.name));
    if (named) return named;
    if (line.printing) {
      const id = index.printings[normalizePrinting(line.printing)];
      if (id) return byId.get(id);
    }
    return undefined;
  };

  for (const line of parsed.lines) {
    const card = find(line);
    if (!card) {
      unknown.push({
        section: line.section,
        name: line.name,
        count: line.count,
        line: line.line,
        suggestions: suggestCards(line.name, index.cards),
      });
      continue;
    }
    const totalsFor = totals[line.section];
    const entry = totalsFor.get(card.id);
    if (entry) entry.count += line.count;
    else totalsFor.set(card.id, { cardId: card.id, name: card.name, count: line.count });
  }

  return {
    main: [...totals.main.values()],
    sideboard: [...totals.sideboard.values()],
    unknown,
    withoutCount: parsed.lines.filter((l) => !l.countGiven).length,
  };
}

/** Suma kart na liście. */
export function totalCount(entries: readonly { count: number }[]): number {
  return entries.reduce((sum, e) => sum + e.count, 0);
}
