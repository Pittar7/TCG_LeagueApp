// Oficjalne API Echoes of Astra: typy rekordów, sprawdzanie struktury i zamiana na model aplikacji.
// Te same reguły sprawdza skrypt npm run eoa:check (specyfikacja 12.30).
// Bez pobierania i bez zapisu do bazy: to robi import kart (#6).

import { abilityPlainText } from "./ability-text";
import {
  CARD_TYPES,
  COLORS,
  FINISHES,
  RARITIES,
  VARIANTS,
  isStarterCardId,
  type EoaCardType,
  type EoaColor,
  type EoaFinish,
  type EoaRarity,
  type EoaVariant,
} from "./catalog";
import { API_STAT_NONE, API_STAT_VARIABLE, parseStat, type Stat } from "./stats";

export const EOA_API_BASE = "https://api.echoesofastra.com";

// --- Rekordy z API -------------------------------------------------------------

export type ApiSet = {
  setId: string;
  setName: string;
  releaseDate: string;
  setImageUrl: string;
  isPublic: boolean;
};

export type ApiCard = {
  cardId: string;
  cardName: string;
  printNumber: string;
  expansionCode: string;
  setId: string;
  finish: string;
  variant: string;
  cardType: string;
  cardSubTypes: string[];
  cardAffinity: string;
  rarity: string;
  renowned: boolean;
  statSupplyCost: number;
  statAttack: number;
  statHealth: number;
  statInfluence: number;
  abilityText: string;
  flavorText: string;
  artistName: string;
  cardImageUrl: string;
  cardImageLargeUrl: string;
};

type FieldType = "string" | "number" | "boolean" | "string[]";

const SET_FIELDS: Record<keyof ApiSet, FieldType> = {
  setId: "string",
  setName: "string",
  releaseDate: "string",
  setImageUrl: "string",
  isPublic: "boolean",
};

const CARD_FIELDS: Record<keyof ApiCard, FieldType> = {
  cardId: "string",
  cardName: "string",
  printNumber: "string",
  expansionCode: "string",
  setId: "string",
  finish: "string",
  variant: "string",
  cardType: "string",
  cardSubTypes: "string[]",
  cardAffinity: "string",
  rarity: "string",
  renowned: "boolean",
  statSupplyCost: "number",
  statAttack: "number",
  statHealth: "number",
  statInfluence: "number",
  abilityText: "string",
  flavorText: "string",
  artistName: "string",
  cardImageUrl: "string",
  cardImageLargeUrl: "string",
};

// Pola, które muszą być takie same we wszystkich wydaniach jednej nazwy.
const GAME_FIELDS = [
  "cardType",
  "cardSubTypes",
  "cardAffinity",
  "rarity",
  "renowned",
  "statSupplyCost",
  "statAttack",
  "statHealth",
  "statInfluence",
  "abilityText",
] as const satisfies readonly (keyof ApiCard)[];

const KNOWN_VALUES: Partial<Record<keyof ApiCard, readonly string[]>> = {
  cardType: CARD_TYPES,
  cardAffinity: COLORS.map((c) => c.value),
  rarity: RARITIES,
  finish: FINISHES,
  variant: VARIANTS,
};

// --- Sprawdzanie ---------------------------------------------------------------

/** Wynik sprawdzenia. Błąd wstrzymuje import, ostrzeżenie oznacza, że trzeba uzupełnić moduł gry. */
export type ApiCheck = {
  errors: string[];
  warnings: string[];
};

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) {
    return value.every((v) => typeof v === "string") ? "string[]" : "array";
  }
  return typeof value;
}

function checkRecords(
  records: unknown[],
  fields: Record<string, FieldType>,
  label: string,
  result: ApiCheck,
) {
  const unknownFields = new Set<string>();
  records.forEach((record, index) => {
    if (typeof record !== "object" || record === null) {
      result.errors.push(`${label} nr ${index + 1}: to nie jest obiekt`);
      return;
    }
    const data = record as Record<string, unknown>;
    for (const [field, type] of Object.entries(fields)) {
      if (!(field in data)) result.errors.push(`${label} nr ${index + 1}: brak pola ${field}`);
      else if (typeOf(data[field]) !== type) {
        result.errors.push(
          `${label} nr ${index + 1}: pole ${field} ma typ ${typeOf(data[field])}, oczekiwano ${type}`,
        );
      }
    }
    for (const field of Object.keys(data)) {
      if (!(field in fields)) unknownFields.add(field);
    }
  });
  for (const field of unknownFields) result.warnings.push(`${label}: nowe pole w API: ${field}`);
}

/** Unikalny klucz wydania. cardId nie jest unikalne (specyfikacja 12.30). */
export function printingKey(
  card: Pick<ApiCard, "expansionCode" | "printNumber" | "finish" | "variant">,
): string {
  return [card.expansionCode, card.printNumber, card.finish, card.variant].join("|");
}

/**
 * Sprawdza odpowiedzi obu endpointów. Zwraca dane z poprawnymi typami
 * tylko wtedy, gdy nie ma błędów. Ostrzeżenia nie blokują.
 */
export function checkApiData(
  setsResponse: unknown,
  cardsResponse: unknown,
): ApiCheck & { sets?: ApiSet[]; cards?: ApiCard[] } {
  const result: ApiCheck = { errors: [], warnings: [] };

  const rawSets = (setsResponse as { Icons?: unknown })?.Icons;
  const rawCards = (cardsResponse as { Cards?: unknown })?.Cards;
  if (!Array.isArray(rawSets)) result.errors.push("getsetsv2: brak listy Icons");
  if (!Array.isArray(rawCards)) result.errors.push("getallcardrecords: brak listy Cards");
  if (result.errors.length > 0) return result;

  checkRecords(rawSets as unknown[], SET_FIELDS, "dodatek", result);
  checkRecords(rawCards as unknown[], CARD_FIELDS, "karta", result);
  if (result.errors.length > 0) return result;

  const sets = rawSets as ApiSet[];
  const cards = rawCards as ApiCard[];

  // Nowe wartości: ostrzeżenie.
  for (const [field, known] of Object.entries(KNOWN_VALUES)) {
    for (const value of new Set(cards.map((c) => c[field as keyof ApiCard]))) {
      if (!known.includes(value as string)) {
        result.warnings.push(`nowa wartość ${field}: ${JSON.stringify(value)}`);
      }
    }
  }

  // Nieznane wartości specjalne statystyk: ostrzeżenie.
  for (const card of cards) {
    for (const field of ["statSupplyCost", "statAttack", "statHealth", "statInfluence"] as const) {
      const value = card[field];
      if (value < 0 && value !== API_STAT_NONE && value !== API_STAT_VARIABLE) {
        result.warnings.push(`${card.cardName}: nieznana wartość ${field} = ${value}`);
      }
    }
  }

  // Unikalne wydania: błąd.
  const keys = new Map<string, number>();
  for (const card of cards) keys.set(printingKey(card), (keys.get(printingKey(card)) ?? 0) + 1);
  for (const [key, count] of keys) {
    if (count > 1) result.errors.push(`wydanie ${key} występuje ${count} razy`);
  }

  // Spójność pól gry w obrębie nazwy: błąd.
  for (const [name, printings] of groupByName(cards)) {
    for (const field of GAME_FIELDS) {
      const values = new Set(printings.map((c) => JSON.stringify(c[field])));
      if (values.size > 1) {
        result.errors.push(`karta "${name}": pole ${field} różni się między wydaniami`);
      }
    }
  }

  // Każdy dodatek z kart musi być na liście dodatków: błąd.
  const setIds = new Set(sets.map((s) => s.setId));
  for (const code of new Set(cards.map((c) => c.expansionCode))) {
    if (!setIds.has(code))
      result.errors.push(`karty z dodatku ${code}, którego nie ma na liście dodatków`);
  }

  // Nowe znaczniki w tekście zdolności: ostrzeżenie.
  const tokens = new Set(cards.flatMap((c) => c.abilityText.match(/\{[^}]*\}/g) ?? []));
  for (const token of tokens) {
    if (token !== "{Exhaust}" && !/^\{\d+\}$/.test(token)) {
      result.warnings.push(`nowy znacznik w tekście zdolności: ${token}`);
    }
  }

  if (result.errors.length > 0) return result;
  return { ...result, sets, cards };
}

function groupByName(cards: readonly ApiCard[]): Map<string, ApiCard[]> {
  const groups = new Map<string, ApiCard[]>();
  for (const card of cards) {
    const list = groups.get(card.cardName) ?? [];
    list.push(card);
    groups.set(card.cardName, list);
  }
  return groups;
}

// --- Model aplikacji -------------------------------------------------------------

/** Dodatek w modelu aplikacji. */
export type EoaSet = {
  code: string;
  name: string;
  /** Data premiery w formacie RRRR-MM-DD albo null, gdy API podało nieczytelną datę. */
  releaseDate: string | null;
  isPublic: boolean;
};

/** Karta: wszystko, co jest takie samo we wszystkich wydaniach tej nazwy. */
export type EoaCard = {
  name: string;
  type: EoaCardType;
  subtypes: string[];
  color: EoaColor;
  rarity: EoaRarity;
  renowned: boolean;
  cost: Stat;
  attack: Stat;
  health: Stat;
  influence: Stat;
  abilityText: string;
  /** Tekst bez znaczników, do wyszukiwania. */
  abilityPlain: string;
  flavorText: string;
};

/** Wydanie: konkretny druk karty. */
export type EoaPrinting = {
  key: string;
  /** cardId z API. Nie jest unikalny, służy do rozpoznania kart startowych. */
  externalId: string;
  setCode: string;
  printNumber: string;
  finish: EoaFinish;
  variant: EoaVariant;
  artist: string;
  imageUrl: string;
  imageLargeUrl: string;
  isStarterCard: boolean;
};

export type EoaCardWithPrintings = {
  card: EoaCard;
  printings: EoaPrinting[];
};

/** Data z API w formacie "M/D/RRRR h:mm:ss AM" na "RRRR-MM-DD". */
export function parseReleaseDate(raw: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(raw);
  if (!match) return null;
  const [, month, day, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

export function toSet(set: ApiSet): EoaSet {
  return {
    code: set.setId,
    name: set.setName,
    releaseDate: parseReleaseDate(set.releaseDate),
    isPublic: set.isPublic,
  };
}

export function toCard(card: ApiCard): EoaCard {
  return {
    name: card.cardName,
    type: card.cardType as EoaCardType,
    subtypes: [...card.cardSubTypes],
    color: card.cardAffinity as EoaColor,
    rarity: card.rarity as EoaRarity,
    renowned: card.renowned,
    cost: parseStat(card.statSupplyCost),
    attack: parseStat(card.statAttack),
    health: parseStat(card.statHealth),
    influence: parseStat(card.statInfluence),
    abilityText: card.abilityText,
    abilityPlain: abilityPlainText(card.abilityText),
    flavorText: card.flavorText,
  };
}

export function toPrinting(card: ApiCard): EoaPrinting {
  return {
    key: printingKey(card),
    externalId: card.cardId,
    setCode: card.expansionCode,
    printNumber: card.printNumber,
    finish: card.finish as EoaFinish,
    variant: card.variant as EoaVariant,
    artist: card.artistName,
    imageUrl: card.cardImageUrl,
    imageLargeUrl: card.cardImageLargeUrl,
    isStarterCard: isStarterCardId(card.cardId),
  };
}

/**
 * Grupuje sprawdzone rekordy w karty z wydaniami, alfabetycznie po nazwie.
 * Zakłada dane po checkApiData bez błędów.
 */
export function groupCards(cards: readonly ApiCard[]): EoaCardWithPrintings[] {
  return [...groupByName(cards)]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([, printings]) => ({
      card: toCard(printings[0]),
      printings: printings.map(toPrinting),
    }));
}
