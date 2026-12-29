// Odczyt kart dla Bazy kart. Połączenie z bazą przychodzi jako parametr.
// Kart jednej gry jest kilkaset, więc pobieramy je raz, a filtrujemy w pamięci (filters.ts).

import { and, eq } from "drizzle-orm";

import { cardPrintings, cardSets, cards, games } from "@/db/schema";
import { getGame } from "@/games/registry";
import type { Db } from "@/server/card-import/repository";

import { applyFieldRules, hiddenCardNames, type ActiveRule } from "@/server/card-rules/apply";
import { listActiveRules } from "@/server/card-rules/service";

import type { CardListItem } from "./filters";
import { comparePrintings, defaultPrinting } from "./printings";

export async function findGameId(db: Db, gameSlug: string): Promise<string | null> {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  return game?.id ?? null;
}

async function printingsOfGame(db: Db, gameId: string) {
  return db
    .select({
      cardId: cardPrintings.cardId,
      key: cardPrintings.key,
      printNumber: cardPrintings.printNumber,
      finish: cardPrintings.finish,
      variant: cardPrintings.variant,
      artist: cardPrintings.artist,
      imageUrl: cardPrintings.imageUrl,
      imageLargeUrl: cardPrintings.imageLargeUrl,
      isStarterCard: cardPrintings.isStarterCard,
      status: cardPrintings.status,
      setCode: cardSets.code,
      setName: cardSets.name,
      setReleaseDate: cardSets.releaseDate,
    })
    .from(cardPrintings)
    .innerJoin(cardSets, eq(cardPrintings.setId, cardSets.id))
    .where(eq(cardSets.gameId, gameId));
}

/**
 * Aktywne karty gry z domyślną grafiką, w formacie listy Bazy kart.
 * Z poprawkami admina, bez kart ukrytych.
 */
export async function listCardItems(db: Db, gameSlug: string): Promise<CardListItem[]> {
  const gameId = await findGameId(db, gameSlug);
  if (!gameId) return [];
  const game = getGame(gameSlug);
  const rules = await listActiveRules(db, gameSlug);
  const hidden = hiddenCardNames(rules);

  const [rawCards, printingRows] = await Promise.all([
    db
      .select()
      .from(cards)
      .where(and(eq(cards.gameId, gameId), eq(cards.status, "active"))),
    printingsOfGame(db, gameId),
  ]);

  const printingsByCard = Map.groupBy(printingRows, (p) => p.cardId);
  const cardRows = rawCards
    .filter((card) => !hidden.has(card.name))
    .map((card) => withRules(card, rules, game.rulesPlainText).card);

  return cardRows.map((card) => {
    const printings = printingsByCard.get(card.id) ?? [];
    const chosen = defaultPrinting(printings);
    return {
      slug: card.slug,
      name: card.name,
      cardType: card.cardType,
      colors: card.colors,
      rarity: card.rarity,
      cost: card.cost,
      rulesPlain: card.rulesPlain,
      subtypes: game.cardSubtypes(card.attributes as Record<string, unknown>),
      setCodes: [...new Set(printings.filter((p) => p.status === "active").map((p) => p.setCode))],
      printNumber: chosen?.printNumber ?? null,
      imageUrl: chosen?.imageUrl ?? null,
    };
  });
}

/** Dodatki gry do filtra, w kolejności premiery. */
export async function listSets(db: Db, gameSlug: string) {
  const gameId = await findGameId(db, gameSlug);
  if (!gameId) return [];
  const rows = await db
    .select({ code: cardSets.code, name: cardSets.name, releaseDate: cardSets.releaseDate })
    .from(cardSets)
    .where(and(eq(cardSets.gameId, gameId), eq(cardSets.status, "active")));
  return rows.sort(
    (a, b) =>
      (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999") ||
      a.code.localeCompare(b.code),
  );
}

function withRules<T extends typeof cards.$inferSelect>(
  card: T,
  rules: readonly ActiveRule[],
  rulesPlainText: (text: string) => string,
) {
  const { card: corrected, correctedFields } = applyFieldRules(
    { ...card, attributes: card.attributes as Record<string, unknown> },
    rules,
    rulesPlainText,
  );
  return { card: corrected, correctedFields };
}

/**
 * Karta ze wszystkimi wydaniami (domyślne pierwsze) albo null. Także karty, których źródło
 * już nie podaje, i ukryte (o tym, czy pokazać ukrytą, decyduje strona).
 * card ma poprawki admina, source to dane ze źródła (do formularza poprawek).
 */
export async function getCardBySlug(db: Db, gameSlug: string, slug: string) {
  const gameId = await findGameId(db, gameSlug);
  if (!gameId) return null;
  const [card] = await db
    .select()
    .from(cards)
    .where(and(eq(cards.gameId, gameId), eq(cards.slug, slug)));
  if (!card) return null;

  const printings = (await printingsOfGame(db, gameId))
    .filter((p) => p.cardId === card.id)
    .sort(comparePrintings);

  const rules = await listActiveRules(db, gameSlug);
  const { card: corrected, correctedFields } = withRules(
    card,
    rules,
    getGame(gameSlug).rulesPlainText,
  );
  const source = { ...card, attributes: card.attributes as Record<string, unknown> };

  return {
    ...corrected,
    attributes: corrected.attributes as Record<string, unknown>,
    printings,
    correctedFields,
    hidden: hiddenCardNames(rules).has(card.name),
    source,
  };
}

export type CardPageData = NonNullable<Awaited<ReturnType<typeof getCardBySlug>>>;
export type CardPagePrinting = CardPageData["printings"][number];

/** Domyślna grafika dla listy nazw kart (np. do podglądu w imporcie). */
export async function defaultImagesByName(db: Db, gameSlug: string, names: readonly string[]) {
  const result = new Map<string, string>();
  if (names.length === 0) return result;
  const gameId = await findGameId(db, gameSlug);
  if (!gameId) return result;
  const wanted = new Set(names);
  const cardRows = await db
    .select({ id: cards.id, name: cards.name })
    .from(cards)
    .where(eq(cards.gameId, gameId));
  const idToName = new Map(cardRows.filter((c) => wanted.has(c.name)).map((c) => [c.id, c.name]));
  const printings = (await printingsOfGame(db, gameId)).filter((p) => idToName.has(p.cardId));
  for (const [cardId, list] of Map.groupBy(printings, (p) => p.cardId)) {
    const image = defaultPrinting(list)?.imageUrl;
    if (image) result.set(idToName.get(cardId)!, image);
  }
  return result;
}
