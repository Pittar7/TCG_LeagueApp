// Przejęcie profilu bez konta kodem od organizatora (specyfikacja 12.32, 12.64).
// Gracz zakłada konto z kodem i dostaje przygotowany profil z całą historią: ustawiamy
// profiles.auth_user_id, bez kopiowania danych.

import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gt, inArray, isNull } from "drizzle-orm";

import {
  appTermsAcceptances,
  auditLog,
  claimAttempts,
  profileClaimCodes,
  profiles,
} from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import {
  CLAIM_MAX_FAILED_PER_HOUR,
  CLAIM_VALID_DAYS,
  claimCodeFromBytes,
  normalizeClaimCode,
} from "./claim-rules";

export class ClaimError extends Error {
  constructor(readonly code: "claim-invalid" | "claim-too-many" | "not-managed") {
    super(code);
  }
}

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

/** Nowy kod dla profilu bez konta. Poprzednie niewykorzystane kody przestają działać. */
export async function createClaimCode(
  db: Db,
  params: { profileId: string; actorId: string },
): Promise<{ code: string; expiresAt: Date }> {
  const code = claimCodeFromBytes(randomBytes(8));
  const expiresAt = new Date(Date.now() + CLAIM_VALID_DAYS * 24 * 60 * 60 * 1000);
  await db.transaction(async (tx) => {
    const [profile] = await tx
      .select({ authUserId: profiles.authUserId, managedBy: profiles.managedByShopId })
      .from(profiles)
      .where(eq(profiles.id, params.profileId))
      .for("update");
    if (!profile || profile.authUserId || !profile.managedBy) throw new ClaimError("not-managed");
    await tx
      .update(profileClaimCodes)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(profileClaimCodes.profileId, params.profileId),
          isNull(profileClaimCodes.usedAt),
          isNull(profileClaimCodes.revokedAt),
        ),
      );
    await tx.insert(profileClaimCodes).values({
      profileId: params.profileId,
      codeHash: hash(normalizeClaimCode(code)!),
      createdBy: params.actorId,
      expiresAt,
    });
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "players.claim-code",
      targetType: "profile",
      targetId: params.profileId,
      after: { expiresAt: expiresAt.toISOString() },
    });
  });
  return { code, expiresAt };
}

export type ClaimCodeState = { expiresAt: Date; usedAt: Date | null; active: boolean };

/** Stan ostatniego kodu każdego profilu (do Panelu → Gracze). */
export async function claimCodeStates(
  db: Db,
  profileIds: string[],
): Promise<Map<string, ClaimCodeState>> {
  const result = new Map<string, ClaimCodeState>();
  if (profileIds.length === 0) return result;
  const rows = await db
    .select({
      profileId: profileClaimCodes.profileId,
      expiresAt: profileClaimCodes.expiresAt,
      usedAt: profileClaimCodes.usedAt,
      revokedAt: profileClaimCodes.revokedAt,
    })
    .from(profileClaimCodes)
    .where(inArray(profileClaimCodes.profileId, profileIds))
    .orderBy(desc(profileClaimCodes.createdAt));
  const now = Date.now();
  for (const r of rows) {
    if (result.has(r.profileId)) continue;
    result.set(r.profileId, {
      expiresAt: r.expiresAt,
      usedAt: r.usedAt,
      active: !r.usedAt && !r.revokedAt && r.expiresAt.getTime() > now,
    });
  }
  return result;
}

const validCode = (codeHash: string) =>
  and(
    eq(profileClaimCodes.codeHash, codeHash),
    isNull(profileClaimCodes.usedAt),
    isNull(profileClaimCodes.revokedAt),
    gt(profileClaimCodes.expiresAt, new Date()),
  );

/** Czy z tego adresu było już za dużo nieudanych prób w ostatniej godzinie. */
export async function tooManyAttempts(db: Db, key: string): Promise<boolean> {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const [row] = await db
    .select({ n: count() })
    .from(claimAttempts)
    .where(and(eq(claimAttempts.key, hash(key)), gt(claimAttempts.createdAt, since)));
  return (row?.n ?? 0) >= CLAIM_MAX_FAILED_PER_HOUR;
}

async function failedAttempt(db: Db, key: string) {
  await db.insert(claimAttempts).values({ key: hash(key) });
}

/**
 * Profil, który da się przejąć tym kodem (nick do podglądu), albo błąd.
 * Nieudana próba liczy się do limitu prób z tego adresu.
 */
export async function findClaimable(
  db: Db,
  input: string,
  attemptKey: string,
): Promise<{ profileId: string; nickname: string }> {
  if (await tooManyAttempts(db, attemptKey)) throw new ClaimError("claim-too-many");
  const code = normalizeClaimCode(input);
  const [row] = code
    ? await db
        .select({ profileId: profiles.id, nickname: profiles.nickname })
        .from(profileClaimCodes)
        .innerJoin(profiles, eq(profiles.id, profileClaimCodes.profileId))
        .where(and(validCode(hash(code)), isNull(profiles.authUserId)))
    : [];
  if (!row) {
    await failedAttempt(db, attemptKey);
    throw new ClaimError("claim-invalid");
  }
  return row;
}

/**
 * Przejęcie: konto Supabase dostaje profil z kodu (jedna transakcja: kod wykorzystany,
 * profil podpięty, akceptacja regulaminu, wpis w logu). Zwraca identyfikator profilu.
 */
export async function claimProfile(
  db: Db,
  input: { code: string; authUserId: string; termsVersion: string },
): Promise<string> {
  const code = normalizeClaimCode(input.code);
  if (!code) throw new ClaimError("claim-invalid");
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ id: profileClaimCodes.id, profileId: profileClaimCodes.profileId })
      .from(profileClaimCodes)
      .where(validCode(hash(code)))
      .for("update");
    if (!found) throw new ClaimError("claim-invalid");
    const [profile] = await tx
      .update(profiles)
      .set({ authUserId: input.authUserId })
      .where(and(eq(profiles.id, found.profileId), isNull(profiles.authUserId)))
      .returning({ id: profiles.id, nickname: profiles.nickname });
    if (!profile) throw new ClaimError("claim-invalid");
    await tx
      .update(profileClaimCodes)
      .set({ usedAt: new Date() })
      .where(eq(profileClaimCodes.id, found.id));
    await tx
      .insert(appTermsAcceptances)
      .values({ profileId: profile.id, version: input.termsVersion })
      .onConflictDoNothing();
    await tx.insert(auditLog).values({
      actorId: profile.id,
      action: "accounts.claim",
      targetType: "profile",
      targetId: profile.id,
      after: { nickname: profile.nickname },
    });
    return profile.id;
  });
}
