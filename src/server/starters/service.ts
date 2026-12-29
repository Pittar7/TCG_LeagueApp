// Talie startowe: oficjalne startery (wspólne dla gry) i gotowe talie sklepów.
// Każdy zapis i archiwizacja trafia do logu zmian. Uprawnienia sprawdzają akcje serwera.

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { auditLog, cardPrintings, cards, games, shops, starterCards, starters } from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import type { CardIndex } from "@/lib/card-list/resolve";

export type StarterKind = "official" | "custom";

export type StarterErrorCode =
  | "unknown-game"
  | "not-found"
  | "name-required"
  | "name-taken"
  | "empty"
  | "invalid-cards"
  | "shop-required";

export class StarterError extends Error {
  constructor(readonly code: StarterErrorCode) {
    super(code);
  }
}

export type StarterSummary = {
  id: string;
  kind: StarterKind;
  shopId: string | null;
  shopName: string | null;
  name: string;
  description: string;
  total: number;
  distinct: number;
  archivedAt: Date | null;
  updatedAt: Date;
};

export type StarterCardRow = { cardId: string; name: string; count: number };

export type StarterDetail = StarterSummary & { cards: StarterCardRow[] };

async function gameIdFor(db: Db, gameSlug: string): Promise<string> {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) throw new StarterError("unknown-game");
  return game.id;
}

/** Wszystkie talie startowe gry z sumą kart. Filtrowanie po uprawnieniach robi strona. */
export async function listStarters(db: Db, gameSlug: string): Promise<StarterSummary[]> {
  const gameId = await gameIdFor(db, gameSlug);
  return db
    .select({
      id: starters.id,
      kind: starters.kind,
      shopId: starters.shopId,
      shopName: shops.name,
      name: starters.name,
      description: starters.description,
      total: sql<number>`coalesce(sum(${starterCards.count}), 0)::int`,
      distinct: sql<number>`count(${starterCards.id})::int`,
      archivedAt: starters.archivedAt,
      updatedAt: starters.updatedAt,
    })
    .from(starters)
    .leftJoin(shops, eq(shops.id, starters.shopId))
    .leftJoin(starterCards, eq(starterCards.starterId, starters.id))
    .where(eq(starters.gameId, gameId))
    .groupBy(starters.id, shops.name)
    .orderBy(asc(starters.kind), asc(starters.name));
}

export async function getStarter(db: Db, id: string): Promise<StarterDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db
    .select({
      id: starters.id,
      kind: starters.kind,
      shopId: starters.shopId,
      shopName: shops.name,
      name: starters.name,
      description: starters.description,
      archivedAt: starters.archivedAt,
      updatedAt: starters.updatedAt,
    })
    .from(starters)
    .leftJoin(shops, eq(shops.id, starters.shopId))
    .where(eq(starters.id, id));
  if (!row) return null;
  const rows = await db
    .select({ cardId: starterCards.cardId, name: cards.name, count: starterCards.count })
    .from(starterCards)
    .innerJoin(cards, eq(cards.id, starterCards.cardId))
    .where(eq(starterCards.starterId, id))
    .orderBy(asc(cards.name));
  return {
    ...row,
    cards: rows,
    total: rows.reduce((s, r) => s + r.count, 0),
    distinct: rows.length,
  };
}

/** Karty gry do rozpoznawania list: nazwy i numery wydań. */
export async function loadCardIndex(db: Db, gameSlug: string): Promise<CardIndex> {
  const gameId = await gameIdFor(db, gameSlug);
  const list = await db
    .select({ id: cards.id, name: cards.name })
    .from(cards)
    .where(eq(cards.gameId, gameId))
    .orderBy(asc(cards.name));
  const prints = await db
    .select({ printNumber: cardPrintings.printNumber, cardId: cardPrintings.cardId })
    .from(cardPrintings)
    .innerJoin(cards, eq(cards.id, cardPrintings.cardId))
    .where(eq(cards.gameId, gameId));
  const printings: Record<string, string> = {};
  for (const p of prints)
    printings[p.printNumber.replace(/[^a-z0-9]/gi, "").toUpperCase()] = p.cardId;
  return { cards: list, printings };
}

/** Karty oznaczone w danych źródła jako startowe (EoA: prefiksy BP, UN, RO). */
export async function starterSuggestions(db: Db, gameSlug: string): Promise<string[]> {
  const gameId = await gameIdFor(db, gameSlug);
  const rows = await db
    .selectDistinct({ id: cards.id })
    .from(cards)
    .innerJoin(cardPrintings, eq(cardPrintings.cardId, cards.id))
    .where(and(eq(cards.gameId, gameId), eq(cardPrintings.isStarterCard, true)));
  return rows.map((r) => r.id);
}

export type SaveStarterInput = {
  gameSlug: string;
  /** Puste przy nowej talii. */
  id?: string;
  kind: StarterKind;
  shopId: string | null;
  name: string;
  description: string;
  cards: { cardId: string; count: number }[];
  actorId: string | null;
};

/** Tworzy albo zmienia talię startową. Skład jest zastępowany w całości. */
export async function saveStarter(db: Db, input: SaveStarterInput): Promise<string> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new StarterError("name-required");
  if (input.kind === "custom" && !input.shopId) throw new StarterError("shop-required");

  // Sumujemy powtórzenia i odrzucamy złe liczby.
  const counts = new Map<string, number>();
  for (const { cardId, count } of input.cards) {
    if (!Number.isInteger(count) || count < 1 || count > 99)
      throw new StarterError("invalid-cards");
    counts.set(cardId, (counts.get(cardId) ?? 0) + count);
  }
  if (counts.size === 0) throw new StarterError("empty");
  if ([...counts.values()].some((c) => c > 99)) throw new StarterError("invalid-cards");

  const gameId = await gameIdFor(db, input.gameSlug);
  const ids = [...counts.keys()];
  if (!ids.every((id) => /^[0-9a-f-]{36}$/i.test(id))) throw new StarterError("invalid-cards");
  const known = await db
    .select({ id: cards.id })
    .from(cards)
    .where(and(eq(cards.gameId, gameId), inArray(cards.id, ids)));
  if (known.length !== ids.length) throw new StarterError("invalid-cards");

  const shopId = input.kind === "official" ? null : input.shopId;
  const description = input.description.trim().slice(0, 500);

  try {
    return await db.transaction(async (tx) => {
      let before: StarterDetail | null = null;
      let starterId = input.id;
      if (starterId) {
        before = await getStarter(tx as unknown as Db, starterId);
        if (!before || before.kind !== input.kind || before.shopId !== shopId) {
          throw new StarterError("not-found");
        }
        await tx
          .update(starters)
          .set({ name, description, updatedBy: input.actorId, updatedAt: new Date() })
          .where(eq(starters.id, starterId));
        await tx.delete(starterCards).where(eq(starterCards.starterId, starterId));
      } else {
        const [row] = await tx
          .insert(starters)
          .values({
            gameId,
            kind: input.kind,
            shopId,
            name,
            description,
            createdBy: input.actorId,
            updatedBy: input.actorId,
          })
          .returning({ id: starters.id });
        starterId = row.id;
      }
      await tx
        .insert(starterCards)
        .values(
          ids.map((cardId) => ({ starterId: starterId!, cardId, count: counts.get(cardId)! })),
        );
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: before ? "starters.update" : "starters.create",
        targetType: "starter",
        targetId: starterId,
        before: before
          ? { name: before.name, description: before.description, cards: before.cards }
          : null,
        after: { name, description, kind: input.kind, shopId, cards: Object.fromEntries(counts) },
      });
      return starterId!;
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new StarterError("name-taken");
    const cause = (error as { cause?: { code?: string } }).cause;
    if (cause?.code === "23505") throw new StarterError("name-taken");
    throw error;
  }
}

/** Archiwizuje albo przywraca talię. Zarchiwizowanej nie można wybrać do nowego sezonu. */
export async function setStarterArchived(
  db: Db,
  params: { id: string; archived: boolean; actorId: string | null },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(starters)
      .set(
        params.archived
          ? { archivedAt: new Date(), archivedBy: params.actorId }
          : { archivedAt: null, archivedBy: null },
      )
      .where(
        and(
          eq(starters.id, params.id),
          params.archived ? isNull(starters.archivedAt) : sql`${starters.archivedAt} is not null`,
        ),
      )
      .returning({ id: starters.id, name: starters.name });
    if (!row) throw new StarterError("not-found");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: params.archived ? "starters.archive" : "starters.restore",
      targetType: "starter",
      targetId: row.id,
      after: { name: row.name },
    });
  });
}

/** Sklepy do wyboru przy gotowej talii. */
export async function listShops(db: Db): Promise<{ id: string; name: string }[]> {
  return db.select({ id: shops.id, name: shops.name }).from(shops).orderBy(asc(shops.name));
}
