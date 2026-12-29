// Odczyt i zapis kart w bazie dla importu.
// Funkcje dostają połączenie z bazą jako parametr, więc działają w aplikacji, w skryptach i w testach.

import { and, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import * as schema from "@/db/schema";
import { cardPrintings, cardSets, cards } from "@/db/schema";
import type { CatalogCard, CatalogPrinting, CatalogSet } from "@/games/types";

import type { CatalogState, ImportChanges } from "./diff";

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type DbOrTx = Db | Tx;

/** Wszystkie dodatki, karty i wydania gry w formacie katalogu. */
export async function loadCatalogState(db: DbOrTx, gameId: string): Promise<CatalogState> {
  const setRows = await db.select().from(cardSets).where(eq(cardSets.gameId, gameId));
  const cardRows = await db.select().from(cards).where(eq(cards.gameId, gameId));
  const printingRows = await db
    .select({ printing: cardPrintings, cardName: cards.name, setCode: cardSets.code })
    .from(cardPrintings)
    .innerJoin(cards, eq(cardPrintings.cardId, cards.id))
    .innerJoin(cardSets, eq(cardPrintings.setId, cardSets.id))
    .where(eq(cards.gameId, gameId));

  return {
    sets: setRows.map((s) => ({
      code: s.code,
      name: s.name,
      releaseDate: s.releaseDate,
      isPublic: s.isPublic,
      status: s.status,
    })),
    cards: cardRows.map((c) => ({
      name: c.name,
      cardType: c.cardType,
      colors: c.colors,
      rarity: c.rarity,
      cost: c.cost,
      rulesText: c.rulesText,
      rulesPlain: c.rulesPlain,
      flavorText: c.flavorText,
      attributes: c.attributes as Record<string, unknown>,
      status: c.status,
    })),
    printings: printingRows.map(({ printing: p, cardName, setCode }) => ({
      key: p.key,
      cardName,
      setCode,
      externalId: p.externalId,
      printNumber: p.printNumber,
      finish: p.finish,
      variant: p.variant,
      artist: p.artist,
      imageUrl: p.imageUrl,
      imageLargeUrl: p.imageLargeUrl,
      isStarterCard: p.isStarterCard,
      status: p.status,
    })),
  };
}

const setValues = (s: CatalogSet) => ({
  code: s.code,
  name: s.name,
  releaseDate: s.releaseDate,
  isPublic: s.isPublic,
});

const cardValues = (c: CatalogCard) => ({
  name: c.name,
  cardType: c.cardType,
  colors: c.colors,
  rarity: c.rarity,
  cost: c.cost,
  rulesText: c.rulesText,
  rulesPlain: c.rulesPlain,
  flavorText: c.flavorText,
  attributes: c.attributes,
});

function printingValues(p: CatalogPrinting, cardId: string, setId: string) {
  return {
    cardId,
    setId,
    key: p.key,
    externalId: p.externalId,
    printNumber: p.printNumber,
    finish: p.finish,
    variant: p.variant,
    artist: p.artist,
    imageUrl: p.imageUrl,
    imageLargeUrl: p.imageLargeUrl,
    isStarterCard: p.isStarterCard,
  };
}

/** Wprowadza zmiany w ramach przekazanej transakcji. Nic nie usuwa: brakujące dostają status "missing". */
export async function applyCatalogChanges(tx: Tx, gameId: string, changes: ImportChanges) {
  const now = sql`now()`;

  // Dodatki.
  if (changes.sets.added.length > 0) {
    await tx.insert(cardSets).values(changes.sets.added.map((s) => ({ gameId, ...setValues(s) })));
  }
  for (const change of changes.sets.changed) {
    await tx
      .update(cardSets)
      .set({ ...setValues(change.after), status: "active", updatedAt: now })
      .where(and(eq(cardSets.gameId, gameId), eq(cardSets.code, change.key)));
  }
  if (changes.sets.missing.length > 0) {
    await tx
      .update(cardSets)
      .set({ status: "missing", updatedAt: now })
      .where(and(eq(cardSets.gameId, gameId), inArray(cardSets.code, changes.sets.missing)));
  }

  // Karty.
  if (changes.cards.added.length > 0) {
    await tx.insert(cards).values(changes.cards.added.map((c) => ({ gameId, ...cardValues(c) })));
  }
  for (const change of changes.cards.changed) {
    await tx
      .update(cards)
      .set({ ...cardValues(change.after), status: "active", updatedAt: now })
      .where(and(eq(cards.gameId, gameId), eq(cards.name, change.key)));
  }
  if (changes.cards.missing.length > 0) {
    await tx
      .update(cards)
      .set({ status: "missing", updatedAt: now })
      .where(and(eq(cards.gameId, gameId), inArray(cards.name, changes.cards.missing)));
  }

  // Wydania potrzebują identyfikatorów kart i dodatków, także tych dodanych przed chwilą.
  const cardIds = new Map(
    (
      await tx
        .select({ id: cards.id, name: cards.name })
        .from(cards)
        .where(eq(cards.gameId, gameId))
    ).map((r) => [r.name, r.id]),
  );
  const setIds = new Map(
    (
      await tx
        .select({ id: cardSets.id, code: cardSets.code })
        .from(cardSets)
        .where(eq(cardSets.gameId, gameId))
    ).map((r) => [r.code, r.id]),
  );
  const idsFor = (p: CatalogPrinting) => {
    const cardId = cardIds.get(p.cardName);
    const setId = setIds.get(p.setCode);
    if (!cardId || !setId)
      throw new Error(`Wydanie ${p.key}: brak karty "${p.cardName}" albo dodatku ${p.setCode}`);
    return { cardId, setId };
  };

  if (changes.printings.added.length > 0) {
    await tx.insert(cardPrintings).values(
      changes.printings.added.map((p) => {
        const { cardId, setId } = idsFor(p);
        return printingValues(p, cardId, setId);
      }),
    );
  }

  // Klucz wydania jest unikalny w grze (zawiera kod dodatku), więc szukamy po kluczu w dodatkach gry.
  const gameSetIds = [...setIds.values()];
  for (const change of changes.printings.changed) {
    const { cardId, setId } = idsFor(change.after);
    await tx
      .update(cardPrintings)
      .set({ ...printingValues(change.after, cardId, setId), status: "active", updatedAt: now })
      .where(and(inArray(cardPrintings.setId, gameSetIds), eq(cardPrintings.key, change.key)));
  }
  if (changes.printings.missing.length > 0) {
    await tx
      .update(cardPrintings)
      .set({ status: "missing", updatedAt: now })
      .where(
        and(
          inArray(cardPrintings.setId, gameSetIds),
          inArray(cardPrintings.key, changes.printings.missing),
        ),
      );
  }
}
