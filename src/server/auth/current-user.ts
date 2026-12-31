// Kim jest użytkownik. Jedyne miejsce, które to ustala (ADR 0010).
//
// 1. Tryb deweloperski: wybrany w pasku „Tryb testowy” profil testowy (ciasteczko) ma pierwszeństwo.
// 2. Sesja Supabase Auth (e-mail i hasło): profil z profiles.auth_user_id.
// 3. Inaczej gość (null). W buildzie produkcyjnym działa wyłącznie punkt 2.

import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";

import { getDb } from "@/db";
import { profiles, roleGrants } from "@/db/schema";
import { activeGrants, warsawToday, type CurrentUser, type Role } from "./permissions";
import { authUser } from "./supabase";

export const TEST_ACCOUNT_COOKIE = "test_profile";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Czy przełącznik kont testowych jest dostępny. Nigdy w buildzie produkcyjnym. */
export function testAccountsEnabled(): boolean {
  return process.env.NODE_ENV === "development";
}

/** Wczytuje profil z rolami. Zwraca null, gdy profilu nie ma. */
export async function loadUser(profileId: string): Promise<CurrentUser | null> {
  const db = getDb();
  const [profile] = await db
    .select({ id: profiles.id, nickname: profiles.nickname, isTestAccount: profiles.isTestAccount })
    .from(profiles)
    .where(eq(profiles.id, profileId));
  if (!profile) return null;
  const grants = await db
    .select({
      role: roleGrants.role,
      shopId: roleGrants.shopId,
      gameId: roleGrants.gameId,
      validFrom: roleGrants.validFrom,
      validTo: roleGrants.validTo,
      revokedAt: roleGrants.revokedAt,
    })
    .from(roleGrants)
    .where(and(eq(roleGrants.profileId, profileId), isNull(roleGrants.revokedAt)));
  return {
    profileId: profile.id,
    nickname: profile.nickname,
    isTestAccount: profile.isTestAccount,
    grants,
  };
}

/**
 * Aktualny użytkownik albo null (gość). Wynik jest zapamiętany na czas jednego żądania.
 * Czyta ciasteczka, więc komponent, który go używa, musi być w Suspense.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Użytkownik jest znany dopiero przy żądaniu: nic z tego nie trafia do wersji prerenderowanej.
  await connection();
  if (testAccountsEnabled()) {
    const profileId = (await cookies()).get(TEST_ACCOUNT_COOKIE)?.value;
    if (profileId && UUID.test(profileId)) {
      const user = await loadUser(profileId);
      // Przełącznik działa wyłącznie na profilach testowych.
      if (user?.isTestAccount) return user;
    }
  }
  const auth = await authUser();
  if (!auth) return null;
  const profileId = await profileForAuthUser(auth.id);
  return profileId ? loadUser(profileId) : null;
});

/** Profil przypisany do konta Supabase albo null (konto bez profilu: rejestracja niedokończona). */
export async function profileForAuthUser(authUserId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.authUserId, authUserId));
  return row?.id ?? null;
}

/** Zalogowane konto Supabase (e-mail), także gdy nie ma jeszcze profilu. */
export const getAuthAccount = cache(async () => {
  await connection();
  return authUser();
});

export type TestAccount = { id: string; nickname: string; roles: Role[] };

/** Profile testowe do przełącznika, z aktywnymi dziś rolami. Pusta lista poza trybem deweloperskim. */
export async function listTestAccounts(): Promise<TestAccount[]> {
  if (!testAccountsEnabled()) return [];
  await connection();
  const db = getDb();
  const rows = await db
    .select({ id: profiles.id, nickname: profiles.nickname })
    .from(profiles)
    .where(eq(profiles.isTestAccount, true))
    .orderBy(profiles.nickname);
  const today = warsawToday();
  return Promise.all(
    rows.map(async (row) => {
      const user = await loadUser(row.id);
      const roles = [...new Set(activeGrants(user, today).map((g) => g.role))];
      return { ...row, roles };
    }),
  );
}
