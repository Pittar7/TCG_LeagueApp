// Sklepy i ligi: zakładanie i zmiany w Panelu. Każda zmiana trafia do logu.
// Uprawnienia sprawdzają akcje serwera (leagues.manage w sklepie, shops.create).

import { and, asc, count, eq } from "drizzle-orm";

import { auditLog, games, leagues, seasons, shops } from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import { accentReadable, isHexColor, isValidSlug } from "./rules";

export type StructureErrorCode =
  | "not-found"
  | "name-required"
  | "invalid-slug"
  | "slug-taken"
  | "invalid-color"
  | "color-unreadable"
  | "in-use";

export class StructureError extends Error {
  constructor(readonly code: StructureErrorCode) {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new StructureError("name-required");
  return name;
}

function isUnique(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } };
  return (e.cause ?? e).code === "23505";
}

export async function listGames(db: Db) {
  return db.select({ id: games.id, name: games.name }).from(games).orderBy(asc(games.name));
}

export async function listShopsAdmin(db: Db) {
  return db
    .select({ id: shops.id, slug: shops.slug, name: shops.name, accentColor: shops.accentColor })
    .from(shops)
    .orderBy(asc(shops.name));
}

/** Ligi do Panelu, także zarchiwizowane, z liczbą sezonów. */
export async function listLeaguesAdmin(db: Db) {
  return db
    .select({
      id: leagues.id,
      slug: leagues.slug,
      name: leagues.name,
      archivedAt: leagues.archivedAt,
      shopId: shops.id,
      shopSlug: shops.slug,
      shopName: shops.name,
      gameName: games.name,
      seasons: count(seasons.id),
    })
    .from(leagues)
    .innerJoin(shops, eq(shops.id, leagues.shopId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .leftJoin(seasons, eq(seasons.leagueId, leagues.id))
    .groupBy(leagues.id, shops.id, games.name)
    .orderBy(asc(shops.name), asc(leagues.name));
}

export async function leagueShop(db: Db, leagueId: string): Promise<string | null> {
  if (!UUID.test(leagueId)) return null;
  const [row] = await db
    .select({ shopId: leagues.shopId })
    .from(leagues)
    .where(eq(leagues.id, leagueId));
  return row?.shopId ?? null;
}

export async function createLeague(
  db: Db,
  input: { shopId: string; gameId: string; name: string; slug: string; actorId: string },
): Promise<string> {
  const name = cleanName(input.name);
  if (!isValidSlug(input.slug)) throw new StructureError("invalid-slug");
  if (!UUID.test(input.shopId) || !UUID.test(input.gameId)) throw new StructureError("not-found");
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(leagues)
        .values({ shopId: input.shopId, gameId: input.gameId, name, slug: input.slug })
        .returning({ id: leagues.id });
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: "leagues.create",
        targetType: "league",
        targetId: row.id,
        after: { name, slug: input.slug, shopId: input.shopId, gameId: input.gameId },
      });
      return row.id;
    });
  } catch (error) {
    if (isUnique(error)) throw new StructureError("slug-taken");
    if ((error as { cause?: { code?: string } }).cause?.code === "23503")
      throw new StructureError("not-found");
    throw error;
  }
}

/** Zmiana nazwy ligi. Adres zostaje, żeby linki działały. */
export async function renameLeague(db: Db, input: { id: string; name: string; actorId: string }) {
  const name = cleanName(input.name);
  await db.transaction(async (tx) => {
    const [before] = await tx
      .select({ name: leagues.name })
      .from(leagues)
      .where(eq(leagues.id, input.id));
    if (!before) throw new StructureError("not-found");
    await tx.update(leagues).set({ name }).where(eq(leagues.id, input.id));
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "leagues.rename",
      targetType: "league",
      targetId: input.id,
      before: { name: before.name },
      after: { name },
    });
  });
}

export async function setLeagueArchived(
  db: Db,
  input: { id: string; archived: boolean; actorId: string },
) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(leagues)
      .set({ archivedAt: input.archived ? new Date() : null })
      .where(eq(leagues.id, input.id))
      .returning({ id: leagues.id });
    if (!row) throw new StructureError("not-found");
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: input.archived ? "leagues.archive" : "leagues.restore",
      targetType: "league",
      targetId: input.id,
    });
  });
}

/** Usuwa ligę bez sezonów. Ligę z sezonami można tylko zarchiwizować. */
export async function deleteLeague(db: Db, input: { id: string; actorId: string }) {
  await db.transaction(async (tx) => {
    const [used] = await tx
      .select({ n: count() })
      .from(seasons)
      .where(eq(seasons.leagueId, input.id));
    if (used.n > 0) throw new StructureError("in-use");
    const [row] = await tx.delete(leagues).where(eq(leagues.id, input.id)).returning({
      id: leagues.id,
      name: leagues.name,
      slug: leagues.slug,
      shopId: leagues.shopId,
    });
    if (!row) throw new StructureError("not-found");
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "leagues.delete",
      targetType: "league",
      targetId: input.id,
      before: row,
    });
  });
}

function cleanColor(value: string): string | null {
  const color = value.trim();
  if (!color) return null;
  if (!isHexColor(color)) throw new StructureError("invalid-color");
  const readable = accentReadable(color);
  if (!readable.light || !readable.dark) throw new StructureError("color-unreadable");
  return color.toLowerCase();
}

export async function createShop(
  db: Db,
  input: { name: string; slug: string; accentColor: string; actorId: string },
): Promise<string> {
  const name = cleanName(input.name);
  if (!isValidSlug(input.slug)) throw new StructureError("invalid-slug");
  const accentColor = cleanColor(input.accentColor);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(shops)
        .values({ name, slug: input.slug, accentColor })
        .returning({ id: shops.id });
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: "shops.create",
        targetType: "shop",
        targetId: row.id,
        after: { name, slug: input.slug, accentColor },
      });
      return row.id;
    });
  } catch (error) {
    if (isUnique(error)) throw new StructureError("slug-taken");
    throw error;
  }
}

export async function updateShop(
  db: Db,
  input: { id: string; name: string; accentColor: string; actorId: string },
) {
  const name = cleanName(input.name);
  const accentColor = cleanColor(input.accentColor);
  await db.transaction(async (tx) => {
    const [before] = await tx
      .select({ name: shops.name, accentColor: shops.accentColor })
      .from(shops)
      .where(and(eq(shops.id, input.id)));
    if (!before) throw new StructureError("not-found");
    await tx.update(shops).set({ name, accentColor }).where(eq(shops.id, input.id));
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "shops.update",
      targetType: "shop",
      targetId: input.id,
      before,
      after: { name, accentColor },
    });
  });
}
