// Zgłoszenia do sezonu: czysta logika bez bazy, z testami.

import type { SeasonStatus } from "@/server/seasons/rules";

export type EntryLevel = "spectator" | "candidate" | "player";
export type EntryStatus = "pending" | "approved" | "rejected" | "withdrawn";
export type StarterChoiceStatus = "none" | "pending" | "approved" | "returned";

export type EntryState = {
  level: EntryLevel;
  status: EntryStatus;
  starterStatus: StarterChoiceStatus;
};

/** Zgłaszać się można w zapisach i w trakcie sezonu. */
export function entriesOpen(status: SeasonStatus): boolean {
  return status === "registration" || status === "active";
}

/** Czy można złożyć (ponownie) zgłoszenie: brak zgłoszenia albo wycofane lub odrzucone. */
export function canSubmit(entry: Pick<EntryState, "status"> | null): boolean {
  return entry === null || entry.status === "withdrawn" || entry.status === "rejected";
}

/**
 * Co gracz widzi przy swoim zgłoszeniu:
 * - pending: zgłoszenie czeka na zatwierdzenie,
 * - choose-starter: zatwierdzony kandydat bez talii albo z odesłanym wyborem,
 * - starter-pending: talia czeka na zatwierdzenie,
 * - player: gracz z zatwierdzoną talią, spectator: widz,
 * - rejected / withdrawn: można zgłosić się ponownie.
 */
export type EntryView =
  | "none"
  | "pending"
  | "choose-starter"
  | "starter-pending"
  | "player"
  | "spectator"
  | "rejected"
  | "withdrawn";

export function entryView(entry: EntryState | null): EntryView {
  if (!entry) return "none";
  if (entry.status === "rejected" || entry.status === "withdrawn") return entry.status;
  if (entry.level === "spectator") return "spectator";
  if (entry.status === "pending") return "pending";
  if (entry.level === "player" || entry.starterStatus === "approved") return "player";
  if (entry.starterStatus === "pending") return "starter-pending";
  return "choose-starter";
}

/** Czy gracz może teraz wybrać talię startową (po zatwierdzeniu, bez talii albo po odesłaniu). */
export function canChooseStarter(entry: EntryState): boolean {
  return entryView(entry) === "choose-starter";
}

/** ID z oficjalnej aplikacji: bez spacji na końcach, 1–40 znaków. */
export function normalizeOfficialId(value: string): string | null {
  const text = value.trim();
  return text.length >= 1 && text.length <= 40 ? text : null;
}
