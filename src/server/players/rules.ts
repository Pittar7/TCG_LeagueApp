// Panel → Gracze: czysta logika list i pól (bez bazy).

import type { EntryLevel, EntryStatus } from "@/server/entries/rules";

export const PLAYER_TABS = ["all", "player", "candidate", "spectator", "no-account"] as const;
export type PlayerTab = (typeof PLAYER_TABS)[number];

export function parseTab(value: string | undefined): PlayerTab {
  return (PLAYER_TABS as readonly string[]).includes(value ?? "") ? (value as PlayerTab) : "all";
}

export type PlayerEntry = { seasonId: string; level: EntryLevel; status: EntryStatus };

export type PlayerSummary = {
  nickname: string;
  noAccount: boolean;
  officialIds: string[];
  entries: PlayerEntry[];
};

/** Zgłoszenia, które się liczą: zatwierdzone i czekające (bez wycofanych i odrzuconych). */
export function activeEntries<T extends PlayerEntry>(entries: T[], seasonId: string | null): T[] {
  return entries.filter(
    (e) =>
      (e.status === "approved" || e.status === "pending") &&
      (seasonId === null || e.seasonId === seasonId),
  );
}

/**
 * Czy gracz pasuje do zakładki, wyszukiwania i sezonu.
 * Poziom liczymy ze zgłoszeń w wybranym sezonie (albo we wszystkich).
 */
export function matchesPlayer(
  player: PlayerSummary,
  filter: { tab: PlayerTab; query: string; seasonId: string | null },
): boolean {
  const query = filter.query.trim().toLowerCase();
  if (
    query &&
    !player.nickname.toLowerCase().includes(query) &&
    !player.officialIds.some((id) => id.toLowerCase().includes(query))
  ) {
    return false;
  }
  const entries = activeEntries(player.entries, filter.seasonId);
  // Przy wybranym sezonie pokazujemy tylko osoby z tego sezonu.
  if (filter.seasonId && entries.length === 0) return false;
  if (filter.tab === "all") return true;
  if (filter.tab === "no-account") return player.noAccount;
  return entries.some((e) => e.level === filter.tab);
}

export type NicknameError = "nickname-length";

/** Nick w aplikacji: bez spacji na brzegach, pojedyncze spacje, 2–32 znaki. */
export function cleanNickname(value: string): string | null {
  const nickname = value.trim().replace(/\s+/g, " ");
  return nickname.length >= 2 && nickname.length <= 32 ? nickname : null;
}
