// Nakładanie reguł admina na karty. Czyste funkcje, bez bazy.

import type { CardCatalog, EditableField, EditableFieldKind } from "@/games/types";

export type CardRuleKind = "card_field" | "hide_card" | "skip_set";

export type ActiveRule = {
  kind: CardRuleKind;
  target: string;
  field: string | null;
  value: unknown;
};

/** Pola karty, na które działają poprawki. Takie same w karcie z bazy i z katalogu. */
export type CorrectableCard = {
  name: string;
  cardType: string;
  colors: string[];
  rarity: string;
  cost: number | null;
  rulesText: string;
  rulesPlain: string;
  flavorText: string;
  attributes: Record<string, unknown>;
};

const ATTRIBUTE_PREFIX = "attributes.";

/** Odczyt pola karty po kluczu z listy pól do poprawki (np. "cost", "attributes.attack"). */
export function readField(card: CorrectableCard, key: string): unknown {
  if (key.startsWith(ATTRIBUTE_PREFIX)) return card.attributes[key.slice(ATTRIBUTE_PREFIX.length)];
  return (card as Record<string, unknown>)[key];
}

/**
 * Karta z poprawkami admina i lista poprawionych pól.
 * Po poprawce tekstu zdolności przeliczamy tekst do wyszukiwania (rulesPlainText z modułu gry).
 */
export function applyFieldRules<T extends CorrectableCard>(
  card: T,
  rules: readonly ActiveRule[],
  rulesPlainText: (text: string) => string,
): { card: T; correctedFields: string[] } {
  const own = rules.filter((r) => r.kind === "card_field" && r.target === card.name && r.field);
  if (own.length === 0) return { card, correctedFields: [] };

  const result = { ...card, attributes: { ...card.attributes } };
  for (const rule of own) {
    const key = rule.field!;
    if (key.startsWith(ATTRIBUTE_PREFIX)) {
      result.attributes[key.slice(ATTRIBUTE_PREFIX.length)] = rule.value;
    } else {
      (result as Record<string, unknown>)[key] = rule.value;
    }
  }
  if (own.some((r) => r.field === "rulesText"))
    result.rulesPlain = rulesPlainText(result.rulesText);
  return { card: result, correctedFields: own.map((r) => r.field!) };
}

export function hiddenCardNames(rules: readonly ActiveRule[]): Set<string> {
  return new Set(rules.filter((r) => r.kind === "hide_card").map((r) => r.target));
}

export function skippedSetCodes(rules: readonly ActiveRule[]): Set<string> {
  return new Set(rules.filter((r) => r.kind === "skip_set").map((r) => r.target));
}

export type SkipResult = {
  catalog: CardCatalog;
  skipped: { sets: string[]; printings: number; cards: string[] };
};

/**
 * Usuwa z katalogu pomijane dodatki, zanim import porówna go z bazą.
 * Karta, której wszystkie wersje są w pomijanych dodatkach, też wypada z katalogu.
 */
export function withoutSkippedSets(catalog: CardCatalog, skipped: ReadonlySet<string>): SkipResult {
  if (skipped.size === 0) return { catalog, skipped: { sets: [], printings: 0, cards: [] } };

  const printings = catalog.printings.filter((p) => !skipped.has(p.setCode));
  const cardsWithPrintings = new Set(printings.map((p) => p.cardName));
  const cards = catalog.cards.filter((c) => cardsWithPrintings.has(c.name));

  return {
    catalog: {
      sets: catalog.sets.filter((s) => !skipped.has(s.code)),
      cards,
      printings,
    },
    skipped: {
      sets: catalog.sets.filter((s) => skipped.has(s.code)).map((s) => s.code),
      printings: catalog.printings.length - printings.length,
      cards: catalog.cards.filter((c) => !cardsWithPrintings.has(c.name)).map((c) => c.name),
    },
  };
}

// --- Wartości z formularza poprawki ----------------------------------------------

export type ParsedValue = { ok: true; value: unknown } | { ok: false; error: "invalid" };

/**
 * Zamienia tekst z formularza na wartość pola. Pusty tekst przy liczbie i statystyce
 * oznacza brak wartości. Statystyka przyjmuje liczbę, „X” (wartość zmienna) albo „–”.
 */
export function parseFieldValue(field: EditableField, raw: string | string[]): ParsedValue {
  const text = Array.isArray(raw) ? "" : raw.trim();
  const kind: EditableFieldKind = field.kind;

  switch (kind) {
    case "integer":
      if (text === "") return { ok: true, value: null };
      return /^\d{1,3}$/.test(text)
        ? { ok: true, value: Number(text) }
        : { ok: false, error: "invalid" };
    case "stat":
      if (text === "" || text === "-" || text === "–") return { ok: true, value: { kind: "none" } };
      if (text.toUpperCase() === "X") return { ok: true, value: { kind: "variable" } };
      return /^\d{1,3}$/.test(text)
        ? { ok: true, value: { kind: "value", value: Number(text) } }
        : { ok: false, error: "invalid" };
    case "text":
    case "longText":
      return text.length <= 2000
        ? { ok: true, value: text.replace(/\r\n/g, "\n") }
        : { ok: false, error: "invalid" };
    case "choice":
      return field.options?.includes(text)
        ? { ok: true, value: text }
        : { ok: false, error: "invalid" };
    case "multiChoice": {
      const values = (Array.isArray(raw) ? raw : [raw]).map((v) => v.trim()).filter(Boolean);
      const known = values.every((v) => field.options?.includes(v));
      return values.length > 0 && known
        ? { ok: true, value: [...new Set(values)].sort() }
        : { ok: false, error: "invalid" };
    }
    case "list":
      return {
        ok: true,
        value: text
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      };
    case "boolean":
      return text === "true" || text === "false"
        ? { ok: true, value: text === "true" }
        : { ok: false, error: "invalid" };
  }
}
