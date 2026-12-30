// Boostery: czysta logika (bez bazy), wspólna dla serwera i formularza w przeglądarce.

export type BoosterStatus =
  "pending_witness" | "pending_admin" | "returned" | "approved" | "withdrawn";

export const MAX_PHOTOS = 6;
export const MAX_PACKS = 24;
/** Największe zdjęcie po zmniejszeniu w telefonie (bajty). */
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
/** Dłuższy bok zdjęcia po zmniejszeniu w telefonie (px). */
export const PHOTO_MAX_SIDE = 1600;

export type BoosterCardLine = { cardId: string; count: number };

/** Łączy powtórzenia tej samej karty i odrzuca liczby spoza 1–99. */
export function mergeCards(lines: readonly BoosterCardLine[]): BoosterCardLine[] {
  const counts = new Map<string, number>();
  for (const line of lines) {
    if (!line.cardId || !Number.isInteger(line.count) || line.count <= 0) continue;
    counts.set(line.cardId, (counts.get(line.cardId) ?? 0) + line.count);
  }
  return [...counts].map(([cardId, count]) => ({ cardId, count: Math.min(count, 99) }));
}

export function totalCards(lines: readonly BoosterCardLine[]): number {
  return lines.reduce((sum, l) => sum + l.count, 0);
}

export type CountCheck = "ok" | "too-few" | "too-many";

/**
 * Czy liczba kart pasuje do liczby boosterów. Rozmiar boostera podaje moduł gry
 * (EoA: 12 kart, token się nie liczy). Za mało kart można wysłać z ostrzeżeniem,
 * za dużo nie: gracz poprawia listę albo zwiększa liczbę boosterów.
 */
export function checkCount(
  total: number,
  packCount: number,
  size: { min: number; max: number },
): CountCheck {
  if (total < size.min * packCount) return "too-few";
  if (total > size.max * packCount) return "too-many";
  return "ok";
}

/** Gracz zmienia albo wycofuje booster tylko przed potwierdzeniem przez świadka. */
export function canEdit(status: BoosterStatus): boolean {
  return status === "pending_witness" || status === "returned";
}

/** Świadek decyduje tylko o wpisie, który na niego czeka. */
export function awaitsWitness(status: BoosterStatus): boolean {
  return status === "pending_witness";
}

/** Admin decyduje o boosterze ponad limit po potwierdzeniu przez świadka. */
export function awaitsAdmin(status: BoosterStatus): boolean {
  return status === "pending_admin";
}

/**
 * Co się dzieje po potwierdzeniu przez świadka: booster w limicie idzie do kolekcji,
 * ponad limit czeka na admina. Gdy świadek sam może zatwierdzać, zamyka oba kroki naraz.
 */
export function afterWitness(
  needsAdmin: boolean,
  witnessIsApprover: boolean,
): "approved" | "pending_admin" {
  return needsAdmin && !witnessIsApprover ? "pending_admin" : "approved";
}

export type PhotoKind = "image/webp" | "image/jpeg" | "image/png";

/** Rozpoznaje format zdjęcia po pierwszych bajtach, a nie po nazwie ani deklaracji przeglądarki. */
export function detectImage(bytes: Uint8Array): PhotoKind | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  return null;
}

/** Wymiary po zmniejszeniu: dłuższy bok najwyżej `maxSide`, bez powiększania. */
export function scaledSize(width: number, height: number, maxSide = PHOTO_MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Data otwarcia boostera wpisywanego przez admina: poprawny dzień, nie przed startem sezonu
 * i nie w przyszłości (np. otwarty w poniedziałek, wpisany w czwartek).
 */
export function validOpenedOn(day: string, seasonStart: string, today: string): boolean {
  if (!DAY.test(day)) return false;
  // Sprawdzenie w obie strony: 30 lutego przeglądarka zamieniłaby na 2 marca
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) return false;
  return day >= seasonStart && day <= today;
}

export type LineChange = { cardId: string; before: number; after: number; delta: number };

/** Różnice między starą a nową listą kart (tylko zmienione karty). Do korekty kolekcji i podglądu. */
export function diffLines(
  before: readonly BoosterCardLine[],
  after: readonly BoosterCardLine[],
): LineChange[] {
  const old = new Map(mergeCards(before).map((l) => [l.cardId, l.count]));
  const now = new Map(mergeCards(after).map((l) => [l.cardId, l.count]));
  const ids = [...new Set([...old.keys(), ...now.keys()])];
  return ids
    .map((cardId) => {
      const b = old.get(cardId) ?? 0;
      const a = now.get(cardId) ?? 0;
      return { cardId, before: b, after: a, delta: a - b };
    })
    .filter((c) => c.delta !== 0);
}

export const MAX_REQUEST_QTY = 10;
export const MAX_GRANT_QTY = 50;

/** Krótki kod boostera dla świadka bez aparatu: 6 pierwszych znaków identyfikatora. */
export function shortCode(id: string): string {
  return id.replace(/-/g, "").slice(0, 6).toUpperCase();
}

/** Czy wpisany kod (bez względu na wielkość liter i spacje) pasuje do boostera. */
export function matchesCode(id: string, code: string): boolean {
  const wanted = code.replace(/[\s-]/g, "").toLowerCase();
  return wanted.length >= 4 && id.replace(/-/g, "").toLowerCase().startsWith(wanted);
}
