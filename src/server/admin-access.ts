// Sprawdzanie uprawnień na serwerze. Każda akcja serwera i każda strona z narzędziami
// admina pyta tutaj. Ukrycie przycisku w interfejsie to tylko wygoda, nie zabezpieczenie.

import "server-only";

import { getCurrentUser } from "./auth/current-user";
import {
  can,
  shopsFor,
  warsawToday,
  type Action,
  type CurrentUser,
  type Scope,
} from "./auth/permissions";

export class AdminAccessError extends Error {
  constructor() {
    super("Brak uprawnień do tej akcji.");
  }
}

/** Czy aktualny użytkownik może wykonać akcję. Do pokazywania i ukrywania elementów. */
export async function isAllowed(action: Action, scope?: Scope): Promise<boolean> {
  const user = await getCurrentUser();
  // Gość nie ma żadnych uprawnień: data nie jest potrzebna.
  return user !== null && can(user, action, warsawToday(), scope);
}

/**
 * Wymaga uprawnienia. Zwraca użytkownika (jego profileId trafia do logu zmian),
 * a bez uprawnienia rzuca AdminAccessError.
 */
export async function requirePermission(action: Action, scope?: Scope): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || !can(user, action, warsawToday(), scope)) throw new AdminAccessError();
  return user;
}

/** Sklepy, w których aktualny użytkownik może wykonać akcję ("all" dla admina głównego). */
export async function allowedShops(action: Action): Promise<"all" | string[]> {
  const user = await getCurrentUser();
  return user ? shopsFor(user, action, warsawToday()) : [];
}
