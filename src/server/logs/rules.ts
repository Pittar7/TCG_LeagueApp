// Panel → Logi (specyfikacja 12.68, 12.70): czyste reguły bez bazy.
// Grupy zdarzeń, klucze tekstów, zmiany „było → jest” i filtry z adresu strony.

export const LOG_GROUPS = [
  "accounts",
  "entries",
  "boosters",
  "cards",
  "roles",
  "leagues",
  "players",
] as const;
export type LogGroup = (typeof LOG_GROUPS)[number];

// Przedrostki kodów akcji w każdej grupie (kod to np. "boosters.confirm")
const GROUP_PREFIXES: Record<LogGroup, string[]> = {
  accounts: ["accounts.", "logs."],
  entries: ["entries.", "collection."],
  boosters: ["boosters."],
  cards: ["cards.", "starters."],
  roles: ["roles.", "role."],
  leagues: ["leagues.", "seasons.", "shops.", "tournaments."],
  players: ["players."],
};

export const groupPrefixes = (group: LogGroup) => GROUP_PREFIXES[group];

export function groupOf(action: string): LogGroup | null {
  for (const group of LOG_GROUPS) {
    if (GROUP_PREFIXES[group].some((p) => action.startsWith(p))) return group;
  }
  return null;
}

/** Klucz tekstu zdarzenia: w kluczach tłumaczeń nie może być kropek. */
export const actionKey = (action: string) => action.replace(/\./g, "_");

export type LogFilters = {
  from: string | null;
  to: string | null;
  actor: string | null;
  group: LogGroup | null;
  player: string | null;
  q: string | null;
  page: number;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const text = (v: string | string[] | undefined, max = 80) => {
  const value = one(v)?.trim();
  return value ? value.slice(0, max) : null;
};

/** Data RRRR-MM-DD, która naprawdę istnieje (np. 30 lutego odpada). */
function validDate(v: string | string[] | undefined): string | null {
  const value = one(v);
  if (!value || !DATE.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : null;
}

export function parseLogFilters(params: Record<string, string | string[] | undefined>): LogFilters {
  const group = one(params.group);
  const page = Number(one(params.page));
  return {
    from: validDate(params.from),
    to: validDate(params.to),
    actor: text(params.actor, 32),
    group: (LOG_GROUPS as readonly string[]).includes(group ?? "") ? (group as LogGroup) : null,
    player: text(params.player, 32),
    q: text(params.q),
    page: Number.isInteger(page) && page > 1 && page < 10_000 ? page : 1,
  };
}

export const activeLogFilters = (f: LogFilters) =>
  [f.from, f.to, f.actor, f.group, f.player, f.q].filter(Boolean).length;

export type Change = { key: string; before: unknown; after: unknown };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * Pola, które się zmieniły. Przy nowym wpisie (bez „było”) wszystkie pola „jest”,
 * przy usunięciu wszystkie pola „było”. Kolejność: jak w danych.
 */
export function changesOf(before: unknown, after: unknown): Change[] {
  const b = asRecord(before);
  const a = asRecord(after);
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return keys
    .filter((key) => !same(b[key], a[key]))
    .map((key) => ({ key, before: b[key], after: a[key] }));
}

/** Pola z powodem albo komentarzem: pokazujemy je wyróżnione. */
export const REASON_KEYS = ["reason", "note", "comment", "decisionNote", "returnNote"];
