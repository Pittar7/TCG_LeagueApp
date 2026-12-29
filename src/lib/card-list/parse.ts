// Odczyt listy kart wklejonej z deckbuildera albo z pliku. Bez bazy i bez gry:
// zwraca linie z nazwą, liczbą i sekcją (talia główna albo sideboard).
// Rozpoznanie nazw w bazie robi resolve.ts.
//
// Obsługiwane formaty (przykłady z deckbuilderów EoA):
// - astraset.pro: "// Deck", "2x Banner Squire" albo "2x Banner Squire (IMP-037)",
// - astrabook.net: "MainDeck:", "3 Guinea Pig", "Sideboard:",
// - oficjalny deckbuilder: JSON [{ "id", "name", "count" }] (bez podziału: cała talia główna),
// - zwykłe listy: "3 Nazwa", "Nazwa x3", "Nazwa (3)", "Nazwa;3", "Nazwa,3", sama nazwa.

export type Section = "main" | "sideboard";

export type ParsedLine = {
  section: Section;
  name: string;
  count: number;
  /** Czy liczba była podana. Bez liczby przyjmujemy 1 i prosimy o sprawdzenie. */
  countGiven: boolean;
  /** Numer wydania podany przy nazwie, np. "IMP-037". */
  printing?: string;
  /** Numer linii (od 1) w tekście albo pozycji w JSON. */
  line: number;
};

export type ParseProblem = { line: number; text: string; code: "invalid-count" | "unreadable" };

export type ParsedList = {
  format: "text" | "json";
  lines: ParsedLine[];
  problems: ParseProblem[];
};

const MAX_COUNT = 99;

const MAIN_HEADER = /^(?:\/\/|#)?\s*(?:main\s*deck|main|deck)\s*:?\s*(?:\(\d+\))?\s*:?$/i;
const SIDE_HEADER = /^(?:\/\/|#)?\s*(?:side\s*board|side)\s*:?\s*(?:\(\d+\))?\s*:?$/i;
const PRINTING = /\s*[([]\s*([a-z]{1,6}-?\d{1,4}[a-z]?)\s*[)\]]\s*$/i;

const COUNT_FIRST = /^(\d+)\s*[x×]?\s+(.+)$/i;
const COUNT_X_LAST = /^(.+?)\s+[x×]\s*(\d+)$/i;
const COUNT_PAREN = /^(.+?)\s*\((\d+)\)$/;
const COUNT_SEPARATOR = /^(.+?)\s*[;\t]\s*(\d+)$/;
const COUNT_COMMA = /^(.+?),\s*(\d+)$/;

/** Rozbija jedną linię na nazwę, liczbę i numer wydania. */
export function parseLine(
  text: string,
): { name: string; count: number; countGiven: boolean; printing?: string } | null {
  let rest = text.trim().replace(/^[-*•]\s+/, "");
  if (!rest) return null;

  let count: number | undefined;
  for (const pattern of [COUNT_FIRST, COUNT_X_LAST, COUNT_PAREN, COUNT_SEPARATOR, COUNT_COMMA]) {
    const match = rest.match(pattern);
    if (!match) continue;
    const [first, second] = [match[1], match[2]];
    const countFirst = pattern === COUNT_FIRST;
    count = Number(countFirst ? first : second);
    rest = (countFirst ? second : first).trim();
    break;
  }

  let printing: string | undefined;
  const printingMatch = rest.match(PRINTING);
  if (printingMatch) {
    printing = printingMatch[1].toUpperCase();
    rest = rest.slice(0, printingMatch.index).trim();
  }

  // Nazwa w cudzysłowie (np. z CSV) bez cudzysłowu.
  rest = rest.replace(/^"(.*)"$/, "$1").trim();
  if (!rest) return null;
  return { name: rest, count: count ?? 1, countGiven: count !== undefined, printing };
}

function parseText(text: string): ParsedList {
  const lines: ParsedLine[] = [];
  const problems: ParseProblem[] = [];
  let section: Section = "main";

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (MAIN_HEADER.test(trimmed)) {
      section = "main";
      return;
    }
    if (SIDE_HEADER.test(trimmed)) {
      section = "sideboard";
      return;
    }
    // Inne komentarze i nagłówki kolumn CSV pomijamy.
    if (trimmed.startsWith("//") || trimmed.startsWith("#")) return;
    if (/^(?:count|qty|quantity|ilość)\s*[;,\t]/i.test(trimmed)) return;

    const parsed = parseLine(trimmed);
    if (!parsed) {
      problems.push({ line, text: trimmed, code: "unreadable" });
      return;
    }
    if (!Number.isInteger(parsed.count) || parsed.count < 1 || parsed.count > MAX_COUNT) {
      problems.push({ line, text: trimmed, code: "invalid-count" });
      return;
    }
    lines.push({ ...parsed, section, line });
  });

  return { format: "text", lines, problems };
}

type JsonEntry = Record<string, unknown>;

function jsonEntries(value: unknown, section: Section, out: ParsedList, start: number) {
  if (!Array.isArray(value)) return;
  value.forEach((item, index) => {
    const line = start + index + 1;
    if (typeof item === "string") {
      const parsed = parseLine(item);
      if (parsed) out.lines.push({ ...parsed, section, line });
      else out.problems.push({ line, text: item, code: "unreadable" });
      return;
    }
    if (!item || typeof item !== "object") return;
    const entry = item as JsonEntry;
    const name = [entry.name, entry.cardName, entry.card, entry.id].find(
      (v): v is string => typeof v === "string" && v.trim() !== "",
    );
    const rawCount = [entry.count, entry.qty, entry.quantity, entry.amount].find(
      (v) => typeof v === "number" || (typeof v === "string" && v.trim() !== ""),
    );
    const count = rawCount === undefined ? 1 : Number(rawCount);
    if (!name) {
      out.problems.push({ line, text: JSON.stringify(item), code: "unreadable" });
      return;
    }
    if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
      out.problems.push({ line, text: name, code: "invalid-count" });
      return;
    }
    out.lines.push({ section, name: name.trim(), count, countGiven: rawCount !== undefined, line });
  });
}

const MAIN_KEYS = ["main", "maindeck", "mainDeck", "deck", "cards"];
const SIDE_KEYS = ["sideboard", "sideBoard", "side"];

function parseJson(data: unknown): ParsedList {
  const out: ParsedList = { format: "json", lines: [], problems: [] };
  if (Array.isArray(data)) {
    jsonEntries(data, "main", out, 0);
    return out;
  }
  if (data && typeof data === "object") {
    const object = data as JsonEntry;
    const main = MAIN_KEYS.map((k) => object[k]).find(Array.isArray);
    const side = SIDE_KEYS.map((k) => object[k]).find(Array.isArray);
    jsonEntries(main, "main", out, 0);
    jsonEntries(side, "sideboard", out, 1000);
  }
  return out;
}

/** Odczytuje listę kart: JSON albo tekst, zależnie od tego, co wklejono. */
export function parseCardList(input: string): ParsedList {
  const text = input.replace(/^\uFEFF/, "").trim();
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      return parseJson(JSON.parse(text));
    } catch {
      // To nie JSON: czytamy jako tekst.
    }
  }
  return parseText(text);
}
