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
 * - cards.delete: usunięcie karty i wyczyszczenie bazy kart (tylko admin główny),
 * - starters.official: oficjalne startery, wspólne dla gry (tylko admin główny),
 * - starters.custom: gotowe talie sklepu (admin główny, organizator i admin pomocniczy tego sklepu),
 * - seasons.manage: sezony i zasady lig sklepu (admin główny i organizator tego sklepu),
 * - entries.approve: zatwierdzanie i odrzucanie graczy, także w trakcie sezonu (admin główny, organizator),
 * - entries.starter: zatwierdzanie talii startowych i odsyłanie wyboru talii (także admin pomocniczy),
 * - shop.manage: ustawienia sklepu, np. regulamin (admin główny, organizator),
 * - leagues.manage: zakładanie i zmiana lig sklepu (admin główny, organizator),
 * - shops.create: zakładanie sklepów i ich nazwa i kolor (tylko admin główny),
 * - roles.manage: nadawanie i odbieranie ról organizatora i pomocniczego (tylko admin główny),
 * - players.manage: Panel → Gracze, profile bez konta i dodawanie ich do sezonu (admin główny, organizator),
 * - boosters.witness: poświadczanie boosterów graczy sklepu jako admin (wszystkie role adminów).
 *   Zwykły gracz sezonu może być świadkiem bez roli: to sprawdza serwis boosterów,
 * - boosters.approve: zatwierdzanie boosterów ponad limit (wszystkie role adminów),
 * - tournaments.manage: terminy turniejów sezonu (admin główny, organizator),
 * - boosters.enter: wpisywanie boosterów za gracza, np. zaległych albo gracza bez konta,
 *   od razu do kolekcji, bez świadka, i bezpośrednia poprawka listy kart (admin główny, organizator),
 * - boosters.grant: dodatkowe boostery: decyzje o prośbach graczy, przyznawanie i cofanie
 *   (admin główny, organizator).
 */
export type Action =
  | "admin.panel"
  | "cards.manage"
  | "cards.delete"
  | "starters.official"
  | "starters.custom"
  | "seasons.manage"
  | "entries.approve"
  | "entries.starter"
  | "shop.manage"
  | "leagues.manage"
  | "shops.create"
  | "roles.manage"
  | "players.manage"
  | "boosters.witness"
  | "boosters.approve"
  | "tournaments.manage"
  | "boosters.enter"
  | "boosters.grant"
  | "links.manage"
  | "logs.view";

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
  "starters.official": ["main_admin"],
  "starters.custom": ["main_admin", "organizer", "helper"],
  "seasons.manage": ["main_admin", "organizer"],
  "entries.approve": ["main_admin", "organizer"],
  "entries.starter": ["main_admin", "organizer", "helper"],
  "shop.manage": ["main_admin", "organizer"],
  "leagues.manage": ["main_admin", "organizer"],
  "shops.create": ["main_admin"],
  "roles.manage": ["main_admin"],
  "players.manage": ["main_admin", "organizer"],
  "boosters.witness": ["main_admin", "organizer", "helper"],
  "boosters.approve": ["main_admin", "organizer", "helper"],
  "tournaments.manage": ["main_admin", "organizer"],
  "boosters.enter": ["main_admin", "organizer"],
  "boosters.grant": ["main_admin", "organizer"],
  // Konta powiązane widzi i rozłącza tylko admin główny (12.63)
  "links.manage": ["main_admin"],
  // Dziennik zmian ma dane osobowe: tylko admin główny (12.68)
  "logs.view": ["main_admin"],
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

/**
 * Sklepy, w których użytkownik może wykonać akcję: "all" dla admina głównego,
 * w przeciwnym razie lista sklepów z jego aktywnych ról (może być pusta).
 */
export function shopsFor(
  user: CurrentUser | null,
  action: Action,
  today: string,
): "all" | string[] {
  const grants = activeGrants(user, today).filter((g) => ROLES_FOR[action].includes(g.role));
  if (grants.some((g) => g.role === "main_admin")) return "all";
  return [...new Set(grants.map((g) => g.shopId).filter((id): id is string => id !== null))];
}
