// Zasady sezonu: czysta logika bez bazy, z testami.

export type SeasonStatus = "draft" | "registration" | "active" | "finished";
export type SeasonFormat = "collection" | "sealed" | "draft";
export type StarterPolicy = "official" | "custom" | "all";

export const SEASON_STATUSES: readonly SeasonStatus[] = [
  "draft",
  "registration",
  "active",
  "finished",
];
export const SEASON_FORMATS: readonly SeasonFormat[] = ["collection", "sealed", "draft"];
/** Formaty, które aplikacja już obsługuje. Pozostałe są widoczne jako „wkrótce”. */
export const SUPPORTED_FORMATS: readonly SeasonFormat[] = ["collection"];
export const STARTER_POLICIES: readonly StarterPolicy[] = ["official", "custom", "all"];

export type StarterOption = {
  id: string;
  kind: "official" | "custom";
  archived: boolean;
};

/** Czy talia danego rodzaju jest dozwolona przez zasadę sezonu. */
export function policyAllows(policy: StarterPolicy, kind: StarterOption["kind"]): boolean {
  return policy === "all" || policy === kind;
}

/**
 * Talie dostępne dla graczy: wybrane przez admina, zgodne z zasadą i niezarchiwizowane.
 * Wybór admina zostaje w bazie także wtedy, gdy zasada go chwilowo wyklucza.
 */
export function availableStarters<T extends StarterOption>(
  options: readonly T[],
  selectedIds: ReadonlySet<string>,
  policy: StarterPolicy,
): T[] {
  return options.filter(
    (s) => selectedIds.has(s.id) && !s.archived && policyAllows(policy, s.kind),
  );
}

/** Domyślny wybór przy nowym sezonie: wszystkie niezarchiwizowane talie zgodne z zasadą. */
export function defaultStarterSelection(
  options: readonly StarterOption[],
  policy: StarterPolicy,
): string[] {
  return options.filter((s) => !s.archived && policyAllows(policy, s.kind)).map((s) => s.id);
}

/** Czy zmiana wymaga powodu: poza szkicem każda zmiana trafia do logu z powodem. */
export function reasonRequired(statusBefore: SeasonStatus | null): boolean {
  return statusBefore !== null && statusBefore !== "draft";
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Data z formularza (RRRR-MM-DD) albo null. Zła data: undefined. */
export function parseDate(value: string): string | null | undefined {
  const text = value.trim();
  if (!text) return null;
  if (!DATE.test(text)) return undefined;
  const date = new Date(`${text}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text
    ? undefined
    : text;
}

/** Sezon widoczny dla graczy: najpierw otwarty (zapisy, trwa), potem ostatni zakończony. Szkic nigdy. */
export function currentSeason<
  T extends { status: SeasonStatus; startsOn: string | null; createdAt: Date },
>(seasons: readonly T[]): T | null {
  const open = seasons.find((s) => s.status === "registration" || s.status === "active");
  if (open) return open;
  const finished = seasons
    .filter((s) => s.status === "finished")
    .sort(
      (a, b) =>
        (b.startsOn ?? "").localeCompare(a.startsOn ?? "") ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  return finished[0] ?? null;
}
