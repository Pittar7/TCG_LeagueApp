// Uprawnienia: czysta logika, bez bazy i bez Next.js, żeby dało się ją testować.
// Kto jest zalogowany, ustala current-user.ts. Tu liczymy tylko, co wolno.

export type Role = "main_admin" | "organizer" | "helper";

/** Rola nadana w role_grants. Daty w formacie RRRR-MM-DD (kolumny typu date). */
export type RoleGrant = {
  role: Role;
  shopId: string | null;
  gameId: string | null;
  validFrom: string | null;
  validTo: string | null;
  revokedAt: Date | null;
};

export type CurrentUser = {
  profileId: string;
  nickname: string;
  isTestAccount: boolean;
  grants: RoleGrant[];
};

/**
 * Akcje sprawdzane na serwerze. Kolejne dochodzą razem z funkcjami (sezony, boostery…).
 * - admin.panel: wejście do Panelu (dowolna aktywna rola admina),
 * - cards.manage: import kart, poprawki, ukrywanie, pomijane dodatki (Baza kart jest wspólna, więc tylko admin główny),
 * - cards.delete: usunięcie karty i wyczyszczenie bazy kart (tylko admin główny).
 */
export type Action = "admin.panel" | "cards.manage" | "cards.delete";

/** Dzisiejsza data w strefie Europe/Warsaw, w formacie RRRR-MM-DD. */
export function warsawToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Czy rola działa w podanym dniu: nieodebrana i w okresie od–do (obie daty włącznie). */
export function isGrantActive(grant: RoleGrant, today: string): boolean {
  if (grant.revokedAt) return false;
  if (grant.validFrom && today < grant.validFrom) return false;
  if (grant.validTo && today > grant.validTo) return false;
  return true;
}

/** Aktywne role użytkownika w danym dniu. */
export function activeGrants(user: CurrentUser | null, today: string): RoleGrant[] {
  return user ? user.grants.filter((g) => isGrantActive(g, today)) : [];
}

/** Zakres akcji: sklep i gra, których dotyczy. Rola bez gry działa we wszystkich grach sklepu. */
export type Scope = { shopId?: string; gameId?: string };

/** Czy rola obejmuje zakres. Admin główny obejmuje wszystko. */
export function grantCovers(grant: RoleGrant, scope: Scope): boolean {
  if (grant.role === "main_admin") return true;
  if (scope.shopId && grant.shopId !== scope.shopId) return false;
  if (scope.gameId && grant.gameId && grant.gameId !== scope.gameId) return false;
  return true;
}

const ROLES_FOR: Record<Action, readonly Role[]> = {
  "admin.panel": ["main_admin", "organizer", "helper"],
  "cards.manage": ["main_admin"],
  "cards.delete": ["main_admin"],
};

/** Czy użytkownik może wykonać akcję. Gość (null) nie może nic z listy. */
export function can(
  user: CurrentUser | null,
  action: Action,
  today: string,
  scope: Scope = {},
): boolean {
  return activeGrants(user, today).some(
    (grant) => ROLES_FOR[action].includes(grant.role) && grantCovers(grant, scope),
  );
}
