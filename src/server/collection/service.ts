// Kolekcja gracza w sezonie: suma wpisów z collection_grants, po nazwach kart.
// Lista kart to karty z dodatków dozwolonych w sezonie (z poprawkami admina, bez ukrytych).

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import {
  auditLog,
  cards,
  collectionGrants,
  games,
  leagues,
  seasonEntries,
  seasons,
  shops,
  starterCards,
  starters,
} from "@/db/schema";
import { getGame } from "@/games/registry";
import type { Db } from "@/server/card-import/repository";
import type { CardListItem } from "@/server/cards/filters";
import { listCardItems } from "@/server/cards/queries";
import { getSeason, setsForGame } from "@/server/seasons/service";
import type { SeasonStatus } from "@/server/seasons/rules";
import { defaultMyColors } from "./progress";

export type CollectionEntry = {
  entryId: string;
  seasonId: string;
  seasonName: string;
  seasonStatus: SeasonStatus;
  leagueName: string;
  shopName: string;
  gameSlug: string;
  starterId: string | null;
  starterName: string | null;
  myColors: string[] | null;
};

/** Sezony, w których gracz ma kolekcję (zatwierdzona talia), najnowsze pierwsze. */
export async function myCollectionEntries(db: Db, profileId: string): Promise<CollectionEntry[]> {
  return db
    .select({
      entryId: seasonEntries.id,
      seasonId: seasons.id,
      seasonName: seasons.name,
      seasonStatus: seasons.status,
      leagueName: leagues.name,
      shopName: shops.name,
      gameSlug: games.slug,
      starterId: seasonEntries.starterId,
      starterName: starters.name,
      myColors: seasonEntries.myColors,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(shops, eq(shops.id, leagues.shopId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .leftJoin(starters, eq(starters.id, seasonEntries.starterId))
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        eq(seasonEntries.status, "approved"),
        eq(seasonEntries.level, "player"),
      ),
    )
    .orderBy(desc(seasons.createdAt));
}

/** Zgłoszenia gracza bez kolekcji (widz, kandydat), do podpowiedzi na pustej stronie. */
export async function entriesWithoutCollection(db: Db, profileId: string) {
  return db
    .select({ level: seasonEntries.level, status: seasonEntries.status })
    .from(seasonEntries)
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        inArray(seasonEntries.status, ["pending", "approved"]),
      ),
    );
}

/** Ile sztuk każdej karty ma gracz (po nazwie, suma wszystkich wpisów). */
/**
 * Filtr źródła kart w kolekcji (12.69): starter albo boostery. Poprawki boosterów
 * (korekty) liczą się do boosterów, bo zmieniają karty z boosterów.
 */
export type CollectionSourceFilter = "all" | "starter" | "booster";
export const COLLECTION_SOURCE_FILTERS: readonly CollectionSourceFilter[] = [
  "all",
  "starter",
  "booster",
];
const SOURCE_KINDS: Record<
  Exclude<CollectionSourceFilter, "all">,
  ("starter" | "booster" | "correction")[]
> = {
  starter: ["starter"],
  booster: ["booster", "correction"],
};

export async function ownedCounts(
  db: Db,
  entryId: string,
  source: CollectionSourceFilter = "all",
): Promise<Map<string, number>> {
  const rows = await db
    .select({ name: cards.name, count: sql<number>`sum(${collectionGrants.count})::int` })
    .from(collectionGrants)
    .innerJoin(cards, eq(cards.id, collectionGrants.cardId))
    .where(
      and(
        eq(collectionGrants.entryId, entryId),
        source === "all" ? undefined : inArray(collectionGrants.source, SOURCE_KINDS[source]),
      ),
    )
    .groupBy(cards.name);
  return new Map(rows.filter((r) => r.count > 0).map((r) => [r.name, r.count]));
}

/** Karty z dodatków dozwolonych w sezonie i kody tych dodatków (w kolejności premiery). */
export async function seasonCards(
  db: Db,
  entry: CollectionEntry,
): Promise<{ items: CardListItem[]; setCodes: string[]; setNames: Map<string, string> }> {
  const season = await getSeason(db, entry.seasonId);
  if (!season) return { items: [], setCodes: [], setNames: new Map() };
  const [game] = await db
    .select({ id: games.id })
    .from(games)
    .where(eq(games.slug, entry.gameSlug));
  const sets = (await setsForGame(db, game.id)).filter((s) => season.setIds.includes(s.id));
  const codes = sets.map((s) => s.code);
  const items = (await listCardItems(db, entry.gameSlug))
    .map((item) => ({ ...item, setCodes: item.setCodes.filter((c) => codes.includes(c)) }))
    .filter((item) => item.setCodes.length > 0);
  return { items, setCodes: codes, setNames: new Map(sets.map((s) => [s.code, s.name])) };
}

/** „Moje kolory”: zapisane przez gracza albo domyślnie frakcje talii startowej. */
export async function effectiveMyColors(db: Db, entry: CollectionEntry): Promise<string[]> {
  if (entry.myColors) return entry.myColors;
  if (!entry.starterId) return [];
  const rows = await db
    .select({ colors: cards.colors })
    .from(starterCards)
    .innerJoin(cards, eq(cards.id, starterCards.cardId))
    .where(eq(starterCards.starterId, entry.starterId));
  return defaultMyColors(
    rows.map((r) => r.colors),
    getGame(entry.gameSlug).colors,
  );
}

/**
 * Zapisuje „moje kolory” gracza. Pusta lista przywraca domyślne (frakcje startera).
 * Zmiana trafia do logu: organizator widzi, kiedy gracz zmienił kolory.
 */
export async function saveMyColors(
  db: Db,
  params: { entryId: string; profileId: string; colors: string[] },
): Promise<boolean> {
  const [entry] = await db
    .select({ id: seasonEntries.id, myColors: seasonEntries.myColors, gameSlug: games.slug })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .where(
      and(eq(seasonEntries.id, params.entryId), eq(seasonEntries.profileId, params.profileId)),
    );
  if (!entry) return false;
  const known = getGame(entry.gameSlug).colors.map((c) => c.value);
  const colors = known.filter((c) => params.colors.includes(c));
  await db.transaction(async (tx) => {
    await tx
      .update(seasonEntries)
      .set({ myColors: colors.length > 0 ? colors : null, updatedAt: new Date() })
      .where(eq(seasonEntries.id, entry.id));
    await tx.insert(auditLog).values({
      actorId: params.profileId,
      action: "collection.my-colors",
      targetType: "season_entry",
      targetId: entry.id,
      before: { myColors: entry.myColors },
      after: { myColors: colors.length > 0 ? colors : null },
    });
  });
  return true;
}
