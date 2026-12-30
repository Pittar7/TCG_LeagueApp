// Boostery graczy: wpis, zmiany przed potwierdzeniem, decyzja świadka (specyfikacja 5.4, 12.56).
// Każda zmiana trafia do logu zmian, z którego składa się też historia boostera.
// Uprawnienia: właściciel zmienia swój wpis, świadkiem jest inny zatwierdzony gracz sezonu
// albo admin sklepu (boosters.witness, sprawdza akcja serwera). Nikt nie poświadcza siebie.

import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";

import {
  auditLog,
  boosterCards,
  boosterOpenings,
  boosterPhotos,
  cardPrintings,
  cardSets,
  cards,
  collectionGrants,
  games,
  leagues,
  profiles,
  seasonEntries,
  seasonSets,
  seasons,
} from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import { getGame } from "@/games/registry";
import type { SeasonStatus } from "@/server/seasons/rules";
import {
  MAX_PACKS,
  MAX_PHOTOS,
  awaitsWitness,
  canEdit,
  checkCount,
  mergeCards,
  totalCards,
  type BoosterCardLine,
  type BoosterStatus,
} from "./rules";

export type BoosterErrorCode =
  | "not-found"
  | "no-season"
  | "invalid-set"
  | "invalid-pack-count"
  | "no-cards"
  | "card-not-in-set"
  | "too-many-cards"
  | "photo-required"
  | "too-many-photos"
  | "wrong-state"
  | "own-booster"
  | "not-witness"
  | "note-required";

export class BoosterError extends Error {
  constructor(readonly code: BoosterErrorCode) {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type BoosterSeason = {
  entryId: string;
  seasonId: string;
  seasonName: string;
  leagueName: string;
  shopId: string;
  gameSlug: string;
  boosterSize: { min: number; max: number };
  sets: { id: string; code: string; name: string }[];
};

/** Sezony, w których gracz może dodać booster: zatwierdzony gracz, sezon w zapisach albo trwa. */
export async function boosterSeasons(db: Db, profileId: string): Promise<BoosterSeason[]> {
  const rows = await db
    .select({
      entryId: seasonEntries.id,
      seasonId: seasons.id,
      seasonName: seasons.name,
      leagueName: leagues.name,
      shopId: leagues.shopId,
      gameSlug: games.slug,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        eq(seasonEntries.status, "approved"),
        eq(seasonEntries.level, "player"),
        inArray(seasons.status, ["registration", "active"]),
      ),
    )
    .orderBy(asc(leagues.name), asc(seasons.name));
  if (rows.length === 0) return [];
  const sets = await db
    .select({
      seasonId: seasonSets.seasonId,
      id: cardSets.id,
      code: cardSets.code,
      name: cardSets.name,
    })
    .from(seasonSets)
    .innerJoin(cardSets, eq(cardSets.id, seasonSets.setId))
    .where(
      inArray(
        seasonSets.seasonId,
        rows.map((r) => r.seasonId),
      ),
    )
    .orderBy(asc(cardSets.releaseDate), asc(cardSets.code));
  return rows.map((r) => ({
    ...r,
    boosterSize: getGame(r.gameSlug)?.boosterSize ?? { min: 1, max: 99 },
    sets: sets
      .filter((s) => s.seasonId === r.seasonId)
      .map(({ id, code, name }) => ({ id, code, name })),
  }));
}

/** Karty, które mają wydanie w podanych dodatkach (z listą tych dodatków). */
export async function cardsInSets(db: Db, setIds: string[]) {
  if (setIds.length === 0) return [];
  const rows = await db
    .selectDistinct({ id: cards.id, name: cards.name, setId: cardPrintings.setId })
    .from(cardPrintings)
    .innerJoin(cards, eq(cards.id, cardPrintings.cardId))
    .where(inArray(cardPrintings.setId, setIds))
    .orderBy(asc(cards.name));
  const result = new Map<string, { id: string; name: string; setIds: string[] }>();
  for (const r of rows) {
    const item = result.get(r.id) ?? { id: r.id, name: r.name, setIds: [] };
    item.setIds.push(r.setId);
    result.set(r.id, item);
  }
  return [...result.values()];
}

async function ownEntry(db: Db | Tx, entryId: string, profileId: string) {
  const [season] = (await boosterSeasons(db as Db, profileId)).filter((s) => s.entryId === entryId);
  if (!season) throw new BoosterError("no-season");
  return season;
}

async function checkCards(db: Db | Tx, setId: string, lines: BoosterCardLine[]) {
  if (lines.length === 0) throw new BoosterError("no-cards");
  const ids = lines.map((l) => l.cardId);
  if (ids.some((id) => !UUID.test(id))) throw new BoosterError("card-not-in-set");
  const inSet = await db
    .selectDistinct({ cardId: cardPrintings.cardId })
    .from(cardPrintings)
    .where(and(eq(cardPrintings.setId, setId), inArray(cardPrintings.cardId, ids)));
  if (inSet.length !== new Set(ids).size) throw new BoosterError("card-not-in-set");
}

export type NewPhoto = { path: string; contentType: string; bytes: number };

export type SaveBoosterInput = {
  entryId: string;
  setId: string;
  packCount: number;
  cards: BoosterCardLine[];
  photos: NewPhoto[];
  actorId: string;
};

function validateShape(input: SaveBoosterInput, season: BoosterSeason, existingPhotos: number) {
  if (!season.sets.some((s) => s.id === input.setId)) throw new BoosterError("invalid-set");
  if (!Number.isInteger(input.packCount) || input.packCount < 1 || input.packCount > MAX_PACKS) {
    throw new BoosterError("invalid-pack-count");
  }
  const lines = mergeCards(input.cards);
  if (checkCount(totalCards(lines), input.packCount, season.boosterSize) === "too-many") {
    throw new BoosterError("too-many-cards");
  }
  if (existingPhotos + input.photos.length === 0) throw new BoosterError("photo-required");
  if (existingPhotos + input.photos.length > MAX_PHOTOS) throw new BoosterError("too-many-photos");
  return lines;
}

/** Nowy booster gracza: czeka na świadka. Zdjęcia są już zapisane w magazynie. */
export async function createBooster(db: Db, input: SaveBoosterInput): Promise<string> {
  const season = await ownEntry(db, input.entryId, input.actorId);
  const lines = validateShape(input, season, 0);
  await checkCards(db, input.setId, lines);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(boosterOpenings)
      .values({ entryId: input.entryId, setId: input.setId, packCount: input.packCount })
      .returning({ id: boosterOpenings.id });
    await tx.insert(boosterCards).values(lines.map((l) => ({ openingId: row.id, ...l })));
    await tx
      .insert(boosterPhotos)
      .values(input.photos.map((p) => ({ openingId: row.id, uploadedBy: input.actorId, ...p })));
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "boosters.submit",
      targetType: "booster_opening",
      targetId: row.id,
      after: {
        setId: input.setId,
        packCount: input.packCount,
        cards: totalCards(lines),
        photos: input.photos.length,
      },
    });
    return row.id;
  });
}

/** Poprawka gracza przed potwierdzeniem: nowa lista kart, dodatkowe zdjęcia. Wraca do świadka. */
export async function updateBooster(db: Db, input: SaveBoosterInput & { id: string }) {
  const opening = await getBooster(db, input.id);
  if (!opening || opening.ownerId !== input.actorId) throw new BoosterError("not-found");
  if (!canEdit(opening.status)) throw new BoosterError("wrong-state");
  const season = await ownEntry(db, opening.entryId, input.actorId);
  const lines = validateShape(
    { ...input, entryId: opening.entryId },
    season,
    opening.photos.length,
  );
  await checkCards(db, input.setId, lines);
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(boosterOpenings)
      .set({
        setId: input.setId,
        packCount: input.packCount,
        status: "pending_witness",
        returnNote: null,
        submittedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(boosterOpenings.id, input.id),
          inArray(boosterOpenings.status, ["pending_witness", "returned"]),
        ),
      )
      .returning({ id: boosterOpenings.id });
    if (!updated) throw new BoosterError("wrong-state");
    await tx.delete(boosterCards).where(eq(boosterCards.openingId, input.id));
    await tx.insert(boosterCards).values(lines.map((l) => ({ openingId: input.id, ...l })));
    if (input.photos.length > 0) {
      await tx
        .insert(boosterPhotos)
        .values(
          input.photos.map((p) => ({ openingId: input.id, uploadedBy: input.actorId, ...p })),
        );
    }
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "boosters.update",
      targetType: "booster_opening",
      targetId: input.id,
      before: { setId: opening.setId, packCount: opening.packCount, cards: opening.totalCards },
      after: {
        setId: input.setId,
        packCount: input.packCount,
        cards: totalCards(lines),
        newPhotos: input.photos.length,
      },
    });
  });
}

export async function withdrawBooster(db: Db, params: { id: string; actorId: string }) {
  const opening = await getBooster(db, params.id);
  if (!opening || opening.ownerId !== params.actorId) throw new BoosterError("not-found");
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(boosterOpenings)
      .set({ status: "withdrawn", updatedAt: new Date() })
      .where(
        and(
          eq(boosterOpenings.id, params.id),
          inArray(boosterOpenings.status, ["pending_witness", "returned"]),
        ),
      )
      .returning({ id: boosterOpenings.id });
    if (!row) throw new BoosterError("wrong-state");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.withdraw",
      targetType: "booster_opening",
      targetId: params.id,
    });
  });
}

export type BoosterDetail = {
  id: string;
  entryId: string;
  ownerId: string;
  ownerNickname: string;
  seasonId: string;
  seasonName: string;
  seasonStatus: SeasonStatus;
  leagueName: string;
  shopId: string;
  gameSlug: string;
  setId: string;
  setCode: string;
  setName: string;
  packCount: number;
  status: BoosterStatus;
  witnessNickname: string | null;
  witnessedAt: Date | null;
  returnNote: string | null;
  submittedAt: Date;
  cards: { cardId: string; name: string; count: number }[];
  totalCards: number;
  photos: { id: string; createdAt: Date }[];
};

export async function getBooster(db: Db | Tx, id: string): Promise<BoosterDetail | null> {
  if (!UUID.test(id)) return null;
  const [row] = await db
    .select({
      id: boosterOpenings.id,
      entryId: boosterOpenings.entryId,
      ownerId: seasonEntries.profileId,
      ownerNickname: profiles.nickname,
      seasonId: seasons.id,
      seasonName: seasons.name,
      seasonStatus: seasons.status,
      leagueName: leagues.name,
      shopId: leagues.shopId,
      gameSlug: games.slug,
      setId: cardSets.id,
      setCode: cardSets.code,
      setName: cardSets.name,
      packCount: boosterOpenings.packCount,
      status: boosterOpenings.status,
      witnessId: boosterOpenings.witnessId,
      witnessedAt: boosterOpenings.witnessedAt,
      returnNote: boosterOpenings.returnNote,
      submittedAt: boosterOpenings.submittedAt,
    })
    .from(boosterOpenings)
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .innerJoin(cardSets, eq(cardSets.id, boosterOpenings.setId))
    .where(eq(boosterOpenings.id, id));
  if (!row) return null;
  const [cardRows, photoRows, witness] = await Promise.all([
    db
      .select({ cardId: boosterCards.cardId, name: cards.name, count: boosterCards.count })
      .from(boosterCards)
      .innerJoin(cards, eq(cards.id, boosterCards.cardId))
      .where(eq(boosterCards.openingId, id))
      .orderBy(asc(cards.name)),
    db
      .select({ id: boosterPhotos.id, createdAt: boosterPhotos.createdAt })
      .from(boosterPhotos)
      .where(eq(boosterPhotos.openingId, id))
      .orderBy(asc(boosterPhotos.createdAt)),
    row.witnessId
      ? db
          .select({ nickname: profiles.nickname })
          .from(profiles)
          .where(eq(profiles.id, row.witnessId))
      : Promise.resolve([]),
  ]);
  return {
    id: row.id,
    entryId: row.entryId,
    ownerId: row.ownerId,
    ownerNickname: row.ownerNickname,
    seasonId: row.seasonId,
    seasonName: row.seasonName,
    seasonStatus: row.seasonStatus,
    leagueName: row.leagueName,
    shopId: row.shopId,
    gameSlug: row.gameSlug,
    setId: row.setId,
    setCode: row.setCode,
    setName: row.setName,
    packCount: row.packCount,
    status: row.status,
    witnessedAt: row.witnessedAt,
    returnNote: row.returnNote,
    submittedAt: row.submittedAt,
    witnessNickname: witness[0]?.nickname ?? null,
    cards: cardRows,
    totalCards: cardRows.reduce((s, c) => s + c.count, 0),
    photos: photoRows,
  };
}

export type BoosterListItem = {
  id: string;
  ownerNickname: string;
  seasonName: string;
  leagueName: string;
  setCode: string;
  packCount: number;
  status: BoosterStatus;
  totalCards: number;
  submittedAt: Date;
};

function listQuery(db: Db) {
  return db
    .select({
      id: boosterOpenings.id,
      ownerNickname: profiles.nickname,
      seasonName: seasons.name,
      leagueName: leagues.name,
      setCode: cardSets.code,
      packCount: boosterOpenings.packCount,
      status: boosterOpenings.status,
      totalCards: sql<number>`coalesce((select sum(${boosterCards.count}) from ${boosterCards} where ${boosterCards.openingId} = ${boosterOpenings.id}), 0)::int`,
      submittedAt: boosterOpenings.submittedAt,
    })
    .from(boosterOpenings)
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(cardSets, eq(cardSets.id, boosterOpenings.setId));
}

/** Boostery gracza, najnowsze na górze. */
export async function myBoosters(db: Db, profileId: string): Promise<BoosterListItem[]> {
  return listQuery(db)
    .where(eq(seasonEntries.profileId, profileId))
    .orderBy(desc(boosterOpenings.submittedAt));
}

/** Sezony, w których profil jest zatwierdzonym graczem (może być świadkiem innych). */
async function playerSeasonIds(db: Db | Tx, profileId: string): Promise<string[]> {
  const rows = await db
    .select({ seasonId: seasonEntries.seasonId })
    .from(seasonEntries)
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        eq(seasonEntries.status, "approved"),
        eq(seasonEntries.level, "player"),
      ),
    );
  return rows.map((r) => r.seasonId);
}

/**
 * Boostery czekające na świadka, które ten profil może poświadczyć: inni gracze jego sezonów
 * oraz gracze sklepów, w których ma rolę admina. Najdłużej czekające na górze.
 */
export async function boostersToWitness(
  db: Db,
  profileId: string,
  adminShops: "all" | string[],
): Promise<BoosterListItem[]> {
  const seasonIds = await playerSeasonIds(db, profileId);
  const scopes = [
    seasonIds.length > 0 ? inArray(seasons.id, seasonIds) : undefined,
    adminShops === "all"
      ? sql`true`
      : adminShops.length > 0
        ? inArray(leagues.shopId, adminShops)
        : undefined,
  ].filter((s) => s !== undefined);
  if (scopes.length === 0) return [];
  return listQuery(db)
    .where(
      and(
        eq(boosterOpenings.status, "pending_witness"),
        ne(seasonEntries.profileId, profileId),
        or(...scopes),
      ),
    )
    .orderBy(asc(boosterOpenings.submittedAt));
}

/** Czy profil może poświadczyć ten booster: nie swój, gracz tego sezonu albo admin sklepu. */
export async function canWitness(
  db: Db | Tx,
  booster: Pick<BoosterDetail, "ownerId" | "seasonId">,
  profileId: string,
  isShopAdmin: boolean,
): Promise<boolean> {
  if (booster.ownerId === profileId) return false;
  if (isShopAdmin) return true;
  return (await playerSeasonIds(db, profileId)).includes(booster.seasonId);
}

/** Czy profil może oglądać booster (zdjęcia, listę): właściciel albo ktoś, kto może być świadkiem. */
export async function canView(
  db: Db,
  booster: Pick<BoosterDetail, "ownerId" | "seasonId">,
  profileId: string,
  isShopAdmin: boolean,
): Promise<boolean> {
  return booster.ownerId === profileId || canWitness(db, booster, profileId, isShopAdmin);
}

async function decisionChecks(db: Db, id: string, actorId: string, isShopAdmin: boolean) {
  const booster = await getBooster(db, id);
  if (!booster) throw new BoosterError("not-found");
  if (booster.ownerId === actorId) throw new BoosterError("own-booster");
  if (!(await canWitness(db, booster, actorId, isShopAdmin))) throw new BoosterError("not-witness");
  if (!awaitsWitness(booster.status)) throw new BoosterError("wrong-state");
  return booster;
}

/** Świadek potwierdza: karty trafiają do kolekcji w tej samej transakcji. */
export async function confirmBooster(
  db: Db,
  params: { id: string; actorId: string; isShopAdmin: boolean },
) {
  const booster = await decisionChecks(db, params.id, params.actorId, params.isShopAdmin);
  await db.transaction(async (tx) => {
    // Warunek na status: druga decyzja w tej samej sprawie nic nie zmieni.
    const [row] = await tx
      .update(boosterOpenings)
      .set({
        status: "approved",
        witnessId: params.actorId,
        witnessedAt: new Date(),
        returnNote: null,
        updatedAt: new Date(),
      })
      .where(and(eq(boosterOpenings.id, params.id), eq(boosterOpenings.status, "pending_witness")))
      .returning({ id: boosterOpenings.id });
    if (!row) throw new BoosterError("wrong-state");
    await tx.insert(collectionGrants).values(
      booster.cards.map((c) => ({
        entryId: booster.entryId,
        cardId: c.cardId,
        count: c.count,
        source: "booster" as const,
        sourceId: booster.id,
        createdBy: params.actorId,
      })),
    );
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.confirm",
      targetType: "booster_opening",
      targetId: params.id,
      after: { cards: booster.totalCards, asAdmin: params.isShopAdmin },
    });
  });
}

/** Świadek odsyła do poprawy z komentarzem widocznym dla gracza. */
export async function returnBooster(
  db: Db,
  params: { id: string; actorId: string; isShopAdmin: boolean; note: string },
) {
  const note = params.note.trim();
  if (note.length < 3) throw new BoosterError("note-required");
  await decisionChecks(db, params.id, params.actorId, params.isShopAdmin);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(boosterOpenings)
      .set({ status: "returned", returnNote: note.slice(0, 500), updatedAt: new Date() })
      .where(and(eq(boosterOpenings.id, params.id), eq(boosterOpenings.status, "pending_witness")))
      .returning({ id: boosterOpenings.id });
    if (!row) throw new BoosterError("wrong-state");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.return",
      targetType: "booster_opening",
      targetId: params.id,
      after: { note },
    });
  });
}

export type BoosterEvent = {
  action: string;
  actorNickname: string | null;
  createdAt: Date;
  note: string | null;
};

/** Oś czasu boostera z logu zmian, od najstarszego wpisu. */
export async function boosterHistory(db: Db, id: string): Promise<BoosterEvent[]> {
  const rows = await db
    .select({
      action: auditLog.action,
      actorNickname: profiles.nickname,
      createdAt: auditLog.createdAt,
      after: auditLog.after,
    })
    .from(auditLog)
    .leftJoin(profiles, eq(profiles.id, auditLog.actorId))
    .where(and(eq(auditLog.targetType, "booster_opening"), eq(auditLog.targetId, id)))
    .orderBy(asc(auditLog.createdAt), asc(auditLog.id));
  return rows.map((r) => ({
    action: r.action,
    actorNickname: r.actorNickname,
    createdAt: r.createdAt,
    note: (r.after as { note?: string } | null)?.note ?? null,
  }));
}

/** Zdjęcie z danymi do sprawdzenia dostępu. */
export async function getPhoto(db: Db, photoId: string) {
  if (!UUID.test(photoId)) return null;
  const [row] = await db
    .select({
      path: boosterPhotos.path,
      contentType: boosterPhotos.contentType,
      openingId: boosterPhotos.openingId,
    })
    .from(boosterPhotos)
    .where(eq(boosterPhotos.id, photoId));
  return row ?? null;
}
