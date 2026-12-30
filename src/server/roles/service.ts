// Role w Panelu: admin główny nadaje i odbiera role organizatora i admina pomocniczego.
// Roli admina głównego nie nadaje się w aplikacji (tylko skryptem admin:grant).
// Roli się nie usuwa, tylko odbiera (revoked_at), więc historia zostaje.

import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { auditLog, games, profiles, roleGrants, shops } from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import { parseDate } from "@/server/seasons/rules";

export type RoleErrorCode =
  | "not-found"
  | "unknown-profile"
  | "invalid-role"
  | "shop-required"
  | "invalid-dates"
  | "already-granted";

export class RoleError extends Error {
  constructor(readonly code: RoleErrorCode) {
    super(code);
  }
}

export const GRANTABLE_ROLES = ["organizer", "helper"] as const;
export type GrantableRole = (typeof GRANTABLE_ROLES)[number];

/** Aktywne (nieodebrane) role z nickami, sklepami i grami. */
export async function listGrants(db: Db) {
  return db
    .select({
      id: roleGrants.id,
      role: roleGrants.role,
      nickname: profiles.nickname,
      shopId: roleGrants.shopId,
      shopName: shops.name,
      gameName: games.name,
      validFrom: roleGrants.validFrom,
      validTo: roleGrants.validTo,
      grantedAt: roleGrants.grantedAt,
    })
    .from(roleGrants)
    .innerJoin(profiles, eq(profiles.id, roleGrants.profileId))
    .leftJoin(shops, eq(shops.id, roleGrants.shopId))
    .leftJoin(games, eq(games.id, roleGrants.gameId))
    .where(isNull(roleGrants.revokedAt))
    .orderBy(asc(roleGrants.role), asc(shops.name), asc(profiles.nickname));
}

export async function grantRole(
  db: Db,
  input: {
    nickname: string;
    role: string;
    shopId: string;
    gameId: string;
    validFrom: string;
    validTo: string;
    actorId: string;
  },
): Promise<void> {
  if (!(GRANTABLE_ROLES as readonly string[]).includes(input.role))
    throw new RoleError("invalid-role");
  if (!input.shopId) throw new RoleError("shop-required");
  const validFrom = parseDate(input.validFrom);
  const validTo = parseDate(input.validTo);
  if (validFrom === undefined || validTo === undefined) throw new RoleError("invalid-dates");
  if (validFrom && validTo && validFrom > validTo) throw new RoleError("invalid-dates");

  const [profile] = await db
    .select({ id: profiles.id, nickname: profiles.nickname })
    .from(profiles)
    .where(sql`lower(${profiles.nickname}) = lower(${input.nickname.trim()})`);
  if (!profile) throw new RoleError("unknown-profile");

  const gameId = input.gameId || null;
  const [existing] = await db
    .select({ id: roleGrants.id })
    .from(roleGrants)
    .where(
      and(
        eq(roleGrants.profileId, profile.id),
        eq(roleGrants.role, input.role as GrantableRole),
        eq(roleGrants.shopId, input.shopId),
        gameId ? eq(roleGrants.gameId, gameId) : isNull(roleGrants.gameId),
        isNull(roleGrants.revokedAt),
      ),
    );
  if (existing) throw new RoleError("already-granted");

  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(roleGrants)
      .values({
        profileId: profile.id,
        role: input.role as GrantableRole,
        shopId: input.shopId,
        gameId,
        validFrom,
        validTo,
        grantedBy: input.actorId,
      })
      .returning({ id: roleGrants.id });
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "roles.grant",
      targetType: "role_grant",
      targetId: row.id,
      after: {
        nickname: profile.nickname,
        role: input.role,
        shopId: input.shopId,
        gameId,
        validFrom,
        validTo,
      },
    });
  });
}

/** Odbiera rolę organizatora albo pomocniczego. Roli admina głównego tu nie odbiera się. */
export async function revokeRole(db: Db, input: { id: string; actorId: string }) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(roleGrants)
      .set({ revokedAt: new Date(), revokedBy: input.actorId })
      .where(
        and(
          eq(roleGrants.id, input.id),
          isNull(roleGrants.revokedAt),
          sql`${roleGrants.role} <> 'main_admin'`,
        ),
      )
      .returning({ id: roleGrants.id, role: roleGrants.role });
    if (!row) throw new RoleError("not-found");
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "roles.revoke",
      targetType: "role_grant",
      targetId: row.id,
      before: { role: row.role },
    });
  });
}
