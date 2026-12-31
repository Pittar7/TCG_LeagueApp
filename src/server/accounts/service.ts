// Konta: profil dla konta Supabase i akceptacja regulaminu aplikacji (specyfikacja 12.61).

import { and, eq, sql } from "drizzle-orm";

import { appTermsAcceptances, auditLog, profiles } from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import { cleanNickname } from "@/server/players/rules";

export type AccountErrorCode = "nickname-length" | "nickname-taken" | "already-has-profile";

export class AccountError extends Error {
  constructor(readonly code: AccountErrorCode) {
    super(code);
  }
}

export async function nicknameTaken(db: Db, nickname: string): Promise<boolean> {
  const [row] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(sql`lower(${profiles.nickname}) = lower(${nickname})`);
  return Boolean(row);
}

/** Zakłada profil dla zalogowanego konta i zapisuje akceptację regulaminu (jedna transakcja). */
export async function createAccountProfile(
  db: Db,
  input: { authUserId: string; nickname: string; termsVersion: string },
): Promise<string> {
  const nickname = cleanNickname(input.nickname);
  if (!nickname) throw new AccountError("nickname-length");
  const [existing] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.authUserId, input.authUserId));
  if (existing) throw new AccountError("already-has-profile");
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(profiles)
        .values({ nickname, authUserId: input.authUserId })
        .returning({ id: profiles.id });
      await tx
        .insert(appTermsAcceptances)
        .values({ profileId: row.id, version: input.termsVersion });
      await tx.insert(auditLog).values({
        actorId: row.id,
        action: "accounts.register",
        targetType: "profile",
        targetId: row.id,
        after: { nickname, termsVersion: input.termsVersion },
      });
      return row.id;
    });
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string; constraint_name?: string } };
    const inner = e.cause ?? e;
    if (inner.code === "23505") {
      if ((inner as { constraint_name?: string }).constraint_name?.includes("auth_user")) {
        throw new AccountError("already-has-profile");
      }
      throw new AccountError("nickname-taken");
    }
    throw error;
  }
}

/** Czy profil zaakceptował daną wersję regulaminu aplikacji. */
export async function acceptedTerms(db: Db, profileId: string, version: string): Promise<boolean> {
  const [row] = await db
    .select({ id: appTermsAcceptances.id })
    .from(appTermsAcceptances)
    .where(
      and(eq(appTermsAcceptances.profileId, profileId), eq(appTermsAcceptances.version, version)),
    );
  return Boolean(row);
}
