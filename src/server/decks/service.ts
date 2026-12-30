// Talie graczy: zapis, odczyt, kopia i usunięcie. Tylko właściciel ma dostęp.

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { cards, deckCards, decks, games } from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import type { DeckLine } from "./compare";

export type DeckErrorCode =
  "not-found" | "name-required" | "name-taken" | "empty" | "invalid-cards";

export class DeckError extends Error {
  constructor(readonly code: DeckErrorCode) {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function gameId(db: Db, gameSlug: string) {
  const [g] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!g) throw new DeckError("not-found");
  return g.id;
}

export type DeckSummary = {
  id: string;
  name: string;
  notes: string;
  updatedAt: Date;
  lines: DeckLine[];
};

/** Talie gracza w grze, ostatnio zmieniane pierwsze, ze składem po nazwach kart. */
export async function listDecks(
  db: Db,
  profileId: string,
  gameSlug: string,
): Promise<DeckSummary[]> {
  const gid = await gameId(db, gameSlug);
  const list = await db
    .select({ id: decks.id, name: decks.name, notes: decks.notes, updatedAt: decks.updatedAt })
    .from(decks)
    .where(and(eq(decks.profileId, profileId), eq(decks.gameId, gid)))
    .orderBy(desc(decks.updatedAt));
  if (list.length === 0) return [];
  const rows = await db
    .select({
      deckId: deckCards.deckId,
      name: cards.name,
      cardId: cards.id,
      section: deckCards.section,
      count: deckCards.count,
    })
    .from(deckCards)
    .innerJoin(cards, eq(cards.id, deckCards.cardId))
    .where(
      inArray(
        deckCards.deckId,
        list.map((d) => d.id),
      ),
    )
    .orderBy(asc(cards.name));
  return list.map((d) => ({ ...d, lines: toLines(rows.filter((r) => r.deckId === d.id)) }));
}

function toLines(
  rows: { name: string; section: "main" | "sideboard"; count: number }[],
): DeckLine[] {
  const byName = new Map<string, DeckLine>();
  for (const r of rows) {
    const line = byName.get(r.name) ?? { name: r.name, main: 0, sideboard: 0 };
    line[r.section] += r.count;
    byName.set(r.name, line);
  }
  return [...byName.values()];
}

export type DeckDetail = {
  id: string;
  name: string;
  notes: string;
  main: { cardId: string; count: number }[];
  sideboard: { cardId: string; count: number }[];
  lines: DeckLine[];
};

/** Talia właściciela (null, gdy nie istnieje albo należy do kogoś innego). */
export async function getDeck(db: Db, id: string, profileId: string): Promise<DeckDetail | null> {
  if (!UUID.test(id)) return null;
  const [deck] = await db
    .select({ id: decks.id, name: decks.name, notes: decks.notes })
    .from(decks)
    .where(and(eq(decks.id, id), eq(decks.profileId, profileId)));
  if (!deck) return null;
  const rows = await db
    .select({
      cardId: deckCards.cardId,
      name: cards.name,
      section: deckCards.section,
      count: deckCards.count,
    })
    .from(deckCards)
    .innerJoin(cards, eq(cards.id, deckCards.cardId))
    .where(eq(deckCards.deckId, id))
    .orderBy(asc(cards.name));
  return {
    ...deck,
    main: rows
      .filter((r) => r.section === "main")
      .map((r) => ({ cardId: r.cardId, count: r.count })),
    sideboard: rows
      .filter((r) => r.section === "sideboard")
      .map((r) => ({ cardId: r.cardId, count: r.count })),
    lines: toLines(rows),
  };
}

function merge(entries: { cardId: string; count: number }[]) {
  const counts = new Map<string, number>();
  for (const { cardId, count } of entries) {
    if (!UUID.test(cardId) || !Number.isInteger(count) || count < 1)
      throw new DeckError("invalid-cards");
    counts.set(cardId, Math.min(99, (counts.get(cardId) ?? 0) + count));
  }
  return counts;
}

function isUnique(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } };
  return (e.cause ?? e).code === "23505";
}

export type SaveDeckInput = {
  id?: string;
  profileId: string;
  gameSlug: string;
  name: string;
  notes: string;
  main: { cardId: string; count: number }[];
  sideboard: { cardId: string; count: number }[];
};

/** Tworzy albo zmienia talię. Skład jest zastępowany w całości. */
export async function saveDeck(db: Db, input: SaveDeckInput): Promise<string> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 80) throw new DeckError("name-required");
  const main = merge(input.main);
  const side = merge(input.sideboard);
  if (main.size === 0 && side.size === 0) throw new DeckError("empty");
  const gid = await gameId(db, input.gameSlug);
  const ids = [...new Set([...main.keys(), ...side.keys()])];
  const known = await db
    .select({ id: cards.id })
    .from(cards)
    .where(and(eq(cards.gameId, gid), inArray(cards.id, ids)));
  if (known.length !== ids.length) throw new DeckError("invalid-cards");

  try {
    return await db.transaction(async (tx) => {
      let deckId = input.id;
      if (deckId) {
        const [own] = await tx
          .update(decks)
          .set({ name, notes: input.notes.slice(0, 2000), updatedAt: new Date() })
          .where(and(eq(decks.id, deckId), eq(decks.profileId, input.profileId)))
          .returning({ id: decks.id });
        if (!own) throw new DeckError("not-found");
        await tx.delete(deckCards).where(eq(deckCards.deckId, deckId));
      } else {
        const [row] = await tx
          .insert(decks)
          .values({
            profileId: input.profileId,
            gameId: gid,
            name,
            notes: input.notes.slice(0, 2000),
          })
          .returning({ id: decks.id });
        deckId = row.id;
      }
      const values = [
        ...[...main].map(([cardId, count]) => ({
          deckId: deckId!,
          cardId,
          section: "main" as const,
          count,
        })),
        ...[...side].map(([cardId, count]) => ({
          deckId: deckId!,
          cardId,
          section: "sideboard" as const,
          count,
        })),
      ];
      await tx.insert(deckCards).values(values);
      return deckId!;
    });
  } catch (error) {
    if (isUnique(error)) throw new DeckError("name-taken");
    throw error;
  }
}

/** Kopia talii z dopiskiem „(kopia)”, „(kopia 2)”… */
export async function copyDeck(
  db: Db,
  params: { id: string; profileId: string; gameSlug: string; suffix: string },
) {
  const deck = await getDeck(db, params.id, params.profileId);
  if (!deck) throw new DeckError("not-found");
  const existing = new Set(
    (await listDecks(db, params.profileId, params.gameSlug)).map((d) => d.name.toLowerCase()),
  );
  let name = `${deck.name} (${params.suffix})`.slice(0, 80);
  for (let i = 2; existing.has(name.toLowerCase()); i++) {
    name = `${deck.name} (${params.suffix} ${i})`.slice(0, 80);
  }
  return saveDeck(db, {
    profileId: params.profileId,
    gameSlug: params.gameSlug,
    name,
    notes: deck.notes,
    main: deck.main,
    sideboard: deck.sideboard,
  });
}

export async function deleteDeck(db: Db, params: { id: string; profileId: string }) {
  if (!UUID.test(params.id)) throw new DeckError("not-found");
  const deleted = await db
    .delete(decks)
    .where(and(eq(decks.id, params.id), eq(decks.profileId, params.profileId)))
    .returning({ id: decks.id });
  if (deleted.length === 0) throw new DeckError("not-found");
}
