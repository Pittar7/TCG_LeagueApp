// Boostery graczy: wpis, zmiany przed potwierdzeniem, decyzja świadka (specyfikacja 5.4, 12.56).
// Każda zmiana trafia do logu zmian, z którego składa się też historia boostera.
// Uprawnienia: właściciel zmienia swój wpis, świadkiem jest inny zatwierdzony gracz sezonu
// albo admin sklepu (boosters.witness, sprawdza akcja serwera). Nikt nie poświadcza siebie.

import { and, asc, count, desc, eq, inArray, ne, or, sql } from "drizzle-orm";

import {
  auditLog,
  boosterCards,
  boosterGrants,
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
  tournaments,
} from "@/db/schema";
import { notSamePerson, ownershipConflict } from "@/server/accounts/links";
import type { Db } from "@/server/card-import/repository";
import { getGame } from "@/games/registry";
import { warsawToday } from "@/server/auth/permissions";
import type { SeasonStatus } from "@/server/seasons/rules";
import {
  REASON_TYPES,
  adminCheck,
  boosterCounter,
  boosterPeriods,
  periodOn,
  type BoosterRules,
  type Counter,
  type Period,
  type ReasonType,
} from "./periods";
import {
  MAX_PACKS,
  MAX_PHOTOS,
  afterWitness,
  awaitsAdmin,
  awaitsWitness,
  canEdit,
  checkCount,
  mergeCards,
  validOpenedOn,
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
  | "linked-account"
  | "not-witness"
  | "not-approver"
  | "note-required"
  | "reason-required"
  | "invalid-opened-on"
  | "no-changes"
  | "pending-correction"
  | "pending-request"
  | "invalid-qty";

export class BoosterError extends Error {
  constructor(readonly code: BoosterErrorCode) {
    super(code);
  }
}

/** Właściciel nie decyduje we własnej sprawie, także z konta powiązanego (12.63). */
async function notOwner(db: Db, ownerId: string, actorId: string) {
  const conflict = await ownershipConflict(db, actorId, ownerId);
  if (conflict) throw new BoosterError(conflict === "own" ? "own-booster" : "linked-account");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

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

// ── Limit i licznik (5.3, 12.57) ──────────────────────────────────────────────

// Dzień otwarcia (data bez strefy) jako tekst RRRR-MM-DD.
const openedDay = sql<string>`to_char(${boosterOpenings.openedOn}, 'YYYY-MM-DD')`;

async function seasonRules(db: Db | Tx, seasonId: string): Promise<BoosterRules | null> {
  const [row] = await db
    .select({
      mode: seasons.boosterMode,
      qty: seasons.boosterQty,
      everyWeeks: seasons.boosterEveryWeeks,
      startsOn: seasons.startsOn,
      endsOn: seasons.endsOn,
      createdDay: sql<string>`to_char(${seasons.createdAt} at time zone 'Europe/Warsaw', 'YYYY-MM-DD')`,
    })
    .from(seasons)
    .where(eq(seasons.id, seasonId));
  if (!row) return null;
  return {
    mode: row.mode,
    qty: row.qty,
    everyWeeks: row.everyWeeks,
    seasonStart: row.startsOn ?? row.createdDay,
    seasonEnd: row.endsOn,
  };
}

/** Okresy sezonu wyliczone z zasad i terminów turniejów. */
export async function seasonPeriods(db: Db | Tx, seasonId: string, today = warsawToday()) {
  const rules = await seasonRules(db, seasonId);
  if (!rules) return [];
  const days = await db
    .select({
      date: sql<string>`to_char(${tournaments.startsAt} at time zone 'Europe/Warsaw', 'YYYY-MM-DD')`,
      opensPeriod: tournaments.opensBoosterPeriod,
    })
    .from(tournaments)
    .where(eq(tournaments.seasonId, seasonId));
  return boosterPeriods(rules, days, today);
}

/** Niewycofane boostery zgłoszenia: dzień dodania i liczba boosterów, od najstarszych. */
async function entryOpenings(db: Db | Tx, entryId: string) {
  return db
    .select({
      id: boosterOpenings.id,
      day: openedDay,
      packs: boosterOpenings.packCount,
      createdAt: boosterOpenings.createdAt,
    })
    .from(boosterOpenings)
    .where(and(eq(boosterOpenings.entryId, entryId), ne(boosterOpenings.status, "withdrawn")))
    .orderBy(asc(boosterOpenings.createdAt));
}

/** Suma dodatkowych boosterów gracza (bez cofniętych). */
async function extraBoosters(db: Db | Tx, entryId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`coalesce(sum(${boosterGrants.qty}), 0)::int` })
    .from(boosterGrants)
    .where(and(eq(boosterGrants.entryId, entryId), sql`${boosterGrants.revokedAt} is null`));
  return row?.n ?? 0;
}

/**
 * Admin zatwierdził booster ponad to, co pokazywał licznik: różnicę dopisujemy jako dodatkowe
 * („ponad limit”), żeby licznik nie zszedł poniżej zera i nie pomniejszał przyszłych okresów (5.3).
 */
export async function grantOverLimit(
  tx: Tx,
  booster: { id: string; entryId: string; seasonId: string },
  actorId: string,
) {
  const state = await limitState(tx, { entryId: booster.entryId, seasonId: booster.seasonId });
  const missing = state.counter.bought - state.counter.entitled;
  if (missing <= 0) return;
  await tx.insert(boosterGrants).values({
    entryId: booster.entryId,
    qty: Math.min(missing, 50),
    source: "over_limit",
    note: "",
    openingId: booster.id,
    grantedBy: actorId,
  });
}

export type LimitState = {
  counter: Counter;
  /** Okres w dniu dodania (dla nowego boostera: dziś). */
  period: Period | null;
  /** Boostery gracza z tego okresu dodane wcześniej. */
  packsInPeriod: number;
};

/**
 * Licznik gracza i stan okresu dla boostera dodanego w podanym dniu.
 * `exclude`: poprawiany booster (liczą się tylko boostery dodane przed nim).
 */
export async function limitState(
  db: Db | Tx,
  params: {
    entryId: string;
    seasonId: string;
    day?: string;
    exclude?: { id: string; createdAt: Date };
  },
): Promise<LimitState> {
  const today = warsawToday();
  const [periods, openings, extra] = await Promise.all([
    seasonPeriods(db, params.seasonId, today),
    entryOpenings(db, params.entryId),
    extraBoosters(db, params.entryId),
  ]);
  const day = params.day ?? today;
  const period = periodOn(periods, day);
  const earlier = params.exclude
    ? openings.filter((o) => o.id !== params.exclude!.id && o.createdAt < params.exclude!.createdAt)
    : openings;
  const packsInPeriod = period
    ? earlier
        .filter((o) => o.day >= period.start && o.day <= period.end)
        .reduce((sum, o) => sum + o.packs, 0)
    : 0;
  return {
    counter: boosterCounter({ periods, today, openings, extra }),
    period,
    packsInPeriod,
  };
}

function cleanReason(
  needsAdmin: boolean,
  type: string | null | undefined,
  note: string | null | undefined,
) {
  if (!needsAdmin) return { reasonType: null, reasonNote: null };
  const reasonType = REASON_TYPES.find((r) => r === type);
  const reasonNote = (note ?? "").trim().slice(0, 500);
  if (!reasonType || reasonNote.length < 3) throw new BoosterError("reason-required");
  return { reasonType: reasonType as ReasonType, reasonNote };
}

async function ownEntry(db: Db | Tx, entryId: string, profileId: string) {
  const [season] = (await boosterSeasons(db as Db, profileId)).filter((s) => s.entryId === entryId);
  if (!season) throw new BoosterError("no-season");
  return season;
}

export async function checkCards(db: Db | Tx, setId: string, lines: BoosterCardLine[]) {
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
  reasonType?: string | null;
  reasonNote?: string | null;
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

/**
 * Nowy booster gracza: czeka na świadka. Zdjęcia są już zapisane w magazynie.
 * Czy wymaga admina, liczymy w transakcji z blokadą na zgłoszenie gracza: dwa wpisy wysłane
 * naraz nie przejdą oba jako „pierwsze w okresie”.
 */
export async function createBooster(db: Db, input: SaveBoosterInput): Promise<string> {
  const season = await ownEntry(db, input.entryId, input.actorId);
  const lines = validateShape(input, season, 0);
  await checkCards(db, input.setId, lines);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.entryId}))`);
    const limit = await limitState(tx, { entryId: input.entryId, seasonId: season.seasonId });
    const check = adminCheck({
      period: limit.period,
      packsInPeriod: limit.packsInPeriod,
      packCount: input.packCount,
    });
    const reason = cleanReason(check.needsAdmin, input.reasonType, input.reasonNote);
    const [row] = await tx
      .insert(boosterOpenings)
      .values({
        entryId: input.entryId,
        setId: input.setId,
        packCount: input.packCount,
        needsAdmin: check.needsAdmin,
        ...reason,
      })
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
        needsAdmin: check.needsAdmin,
        ...reason,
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
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${opening.entryId}))`);
    // Okres liczymy według dnia dodania wpisu, bez niego samego i bez boosterów dodanych po nim.
    const limit = await limitState(tx, {
      entryId: opening.entryId,
      seasonId: opening.seasonId,
      day: opening.openedOn,
      exclude: { id: opening.id, createdAt: opening.createdAt },
    });
    const check = adminCheck({
      period: limit.period,
      packsInPeriod: limit.packsInPeriod,
      packCount: input.packCount,
    });
    const reason = cleanReason(check.needsAdmin, input.reasonType, input.reasonNote);
    const [updated] = await tx
      .update(boosterOpenings)
      .set({
        setId: input.setId,
        packCount: input.packCount,
        needsAdmin: check.needsAdmin,
        ...reason,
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
  createdAt: Date;
  /** Dzień otwarcia (RRRR-MM-DD): według niego booster należy do okresu. */
  openedOn: string;
  adminNote: string | null;
  addedByNickname: string | null;
  needsAdmin: boolean;
  reasonType: ReasonType | null;
  reasonNote: string | null;
  adminNickname: string | null;
  adminAt: Date | null;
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
      createdAt: boosterOpenings.createdAt,
      openedOn: openedDay,
      adminNote: boosterOpenings.adminNote,
      addedBy: boosterOpenings.addedBy,
      needsAdmin: boosterOpenings.needsAdmin,
      reasonType: boosterOpenings.reasonType,
      reasonNote: boosterOpenings.reasonNote,
      adminId: boosterOpenings.adminId,
      adminAt: boosterOpenings.adminAt,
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
  const nickOf = (profileId: string | null) =>
    profileId
      ? db.select({ nickname: profiles.nickname }).from(profiles).where(eq(profiles.id, profileId))
      : Promise.resolve([]);
  const [cardRows, photoRows, witness, admin, added] = await Promise.all([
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
    nickOf(row.witnessId),
    nickOf(row.adminId),
    nickOf(row.addedBy),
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
    createdAt: row.createdAt,
    openedOn: row.openedOn,
    adminNote: row.adminNote,
    addedByNickname: added[0]?.nickname ?? null,
    needsAdmin: row.needsAdmin,
    reasonType: row.reasonType,
    reasonNote: row.reasonNote,
    adminNickname: admin[0]?.nickname ?? null,
    adminAt: row.adminAt,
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
  openedOn: string;
  addedByAdmin: boolean;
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
      openedOn: openedDay,
      addedByAdmin: sql<boolean>`${boosterOpenings.addedBy} is not null`,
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
        notSamePerson(seasonEntries.profileId, profileId),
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
  // Konto powiązane z właścicielem to ta sama osoba (12.63)
  if (await ownershipConflict(db as Db, profileId, booster.ownerId)) return false;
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
  await notOwner(db, booster.ownerId, actorId);
  if (!(await canWitness(db, booster, actorId, isShopAdmin))) throw new BoosterError("not-witness");
  if (!awaitsWitness(booster.status)) throw new BoosterError("wrong-state");
  return booster;
}

type BoosterForGrants = { id: string; entryId: string; cards: BoosterCardLine[] };

async function grantCards(tx: Tx, booster: BoosterForGrants, actorId: string) {
  await tx.insert(collectionGrants).values(
    booster.cards.map((c) => ({
      entryId: booster.entryId,
      cardId: c.cardId,
      count: c.count,
      source: "booster" as const,
      sourceId: booster.id,
      createdBy: actorId,
    })),
  );
}

/**
 * Świadek potwierdza. Booster w limicie: karty trafiają do kolekcji w tej samej transakcji.
 * Ponad limit: czeka na admina, chyba że świadek sam może zatwierdzać (zamyka oba kroki).
 */
export async function confirmBooster(
  db: Db,
  params: { id: string; actorId: string; isShopAdmin: boolean; isApprover: boolean },
): Promise<"approved" | "pending_admin"> {
  const booster = await decisionChecks(db, params.id, params.actorId, params.isShopAdmin);
  const next = afterWitness(booster.needsAdmin, params.isApprover);
  await db.transaction(async (tx) => {
    // Warunek na status: druga decyzja w tej samej sprawie nic nie zmieni.
    const now = new Date();
    const [row] = await tx
      .update(boosterOpenings)
      .set({
        status: next,
        witnessId: params.actorId,
        witnessedAt: now,
        returnNote: null,
        ...(next === "approved" && booster.needsAdmin
          ? { adminId: params.actorId, adminAt: now }
          : {}),
        updatedAt: now,
      })
      .where(and(eq(boosterOpenings.id, params.id), eq(boosterOpenings.status, "pending_witness")))
      .returning({ id: boosterOpenings.id });
    if (!row) throw new BoosterError("wrong-state");
    if (next === "approved") {
      await grantCards(tx, booster, params.actorId);
      if (booster.needsAdmin) await grantOverLimit(tx, booster, params.actorId);
    }
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.confirm",
      targetType: "booster_opening",
      targetId: params.id,
      after: { cards: booster.totalCards, asAdmin: params.isShopAdmin, next },
    });
  });
  return next;
}

async function adminChecks(db: Db, id: string, actorId: string) {
  const booster = await getBooster(db, id);
  if (!booster) throw new BoosterError("not-found");
  await notOwner(db, booster.ownerId, actorId);
  if (!awaitsAdmin(booster.status)) throw new BoosterError("wrong-state");
  return booster;
}

/** Admin zatwierdza booster ponad limit (po świadku): karty trafiają do kolekcji. */
export async function approveBooster(db: Db, params: { id: string; actorId: string }) {
  const booster = await adminChecks(db, params.id, params.actorId);
  await db.transaction(async (tx) => {
    const now = new Date();
    const [row] = await tx
      .update(boosterOpenings)
      .set({ status: "approved", adminId: params.actorId, adminAt: now, updatedAt: now })
      .where(and(eq(boosterOpenings.id, params.id), eq(boosterOpenings.status, "pending_admin")))
      .returning({ id: boosterOpenings.id });
    if (!row) throw new BoosterError("wrong-state");
    await grantCards(tx, booster, params.actorId);
    await grantOverLimit(tx, booster, params.actorId);
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.approve",
      targetType: "booster_opening",
      targetId: params.id,
      after: { cards: booster.totalCards, packCount: booster.packCount },
    });
  });
}

/** Admin odsyła booster ponad limit do poprawy, z komentarzem. Gracz wysyła go od nowa. */
export async function adminReturnBooster(
  db: Db,
  params: { id: string; actorId: string; note: string },
) {
  const note = params.note.trim();
  if (note.length < 3) throw new BoosterError("note-required");
  await adminChecks(db, params.id, params.actorId);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(boosterOpenings)
      .set({ status: "returned", returnNote: note.slice(0, 500), updatedAt: new Date() })
      .where(and(eq(boosterOpenings.id, params.id), eq(boosterOpenings.status, "pending_admin")))
      .returning({ id: boosterOpenings.id });
    if (!row) throw new BoosterError("wrong-state");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.admin-return",
      targetType: "booster_opening",
      targetId: params.id,
      after: { note },
    });
  });
}

/** Boostery czekające na admina w sklepach użytkownika (bez jego własnych). */
export async function boostersToApprove(
  db: Db,
  profileId: string,
  shops: "all" | string[],
): Promise<BoosterListItem[]> {
  if (shops !== "all" && shops.length === 0) return [];
  return listQuery(db)
    .where(
      and(
        eq(boosterOpenings.status, "pending_admin"),
        notSamePerson(seasonEntries.profileId, profileId),
        shops === "all" ? undefined : inArray(leagues.shopId, shops),
      ),
    )
    .orderBy(asc(boosterOpenings.submittedAt));
}

export async function approvalCount(db: Db, profileId: string, shops: "all" | string[]) {
  if (shops !== "all" && shops.length === 0) return 0;
  const [row] = await db
    .select({ n: count() })
    .from(boosterOpenings)
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(
      and(
        eq(boosterOpenings.status, "pending_admin"),
        notSamePerson(seasonEntries.profileId, profileId),
        shops === "all" ? undefined : inArray(leagues.shopId, shops),
      ),
    );
  return row.n;
}

/** Inne boostery gracza z okresu tego boostera (dla admina przy decyzji). */
export async function boostersInSamePeriod(db: Db, booster: BoosterDetail) {
  const periods = await seasonPeriods(db, booster.seasonId);
  const period = periodOn(periods, booster.openedOn);
  const openings = await entryOpenings(db, booster.entryId);
  return {
    period,
    others: openings.filter(
      (o) => o.id !== booster.id && period && o.day >= period.start && o.day <= period.end,
    ),
  };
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

// ── Boostery wpisane przez admina (11.1, 12.9, 12.58) ────────────────────────

export type AdminEntryTarget = BoosterSeason & {
  profileId: string;
  nickname: string;
  shopId: string;
  seasonStart: string;
  noAccount: boolean;
};

/**
 * Zgłoszenie, do którego admin może wpisać booster: zatwierdzony gracz (nie widz, nie kandydat)
 * w sezonie w zapisach albo w trakcie. Uprawnienie w sklepie sprawdza akcja serwera.
 */
export async function adminEntryTarget(
  db: Db | Tx,
  entryId: string,
): Promise<AdminEntryTarget | null> {
  if (!UUID.test(entryId)) return null;
  const [row] = await db
    .select({
      entryId: seasonEntries.id,
      profileId: seasonEntries.profileId,
      nickname: profiles.nickname,
      noAccount: sql<boolean>`${profiles.managedByShopId} is not null and ${profiles.authUserId} is null`,
      seasonId: seasons.id,
      seasonName: seasons.name,
      leagueName: leagues.name,
      shopId: leagues.shopId,
      gameSlug: games.slug,
      startsOn: seasons.startsOn,
      seasonCreatedDay: sql<string>`to_char(${seasons.createdAt} at time zone 'Europe/Warsaw', 'YYYY-MM-DD')`,
    })
    .from(seasonEntries)
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .where(
      and(
        eq(seasonEntries.id, entryId),
        eq(seasonEntries.status, "approved"),
        eq(seasonEntries.level, "player"),
        inArray(seasons.status, ["registration", "active"]),
      ),
    );
  if (!row) return null;
  const sets = await db
    .select({ id: cardSets.id, code: cardSets.code, name: cardSets.name })
    .from(seasonSets)
    .innerJoin(cardSets, eq(cardSets.id, seasonSets.setId))
    .where(eq(seasonSets.seasonId, row.seasonId))
    .orderBy(asc(cardSets.releaseDate), asc(cardSets.code));
  return {
    entryId: row.entryId,
    profileId: row.profileId,
    nickname: row.nickname,
    noAccount: row.noAccount,
    seasonId: row.seasonId,
    seasonName: row.seasonName,
    leagueName: row.leagueName,
    shopId: row.shopId,
    gameSlug: row.gameSlug,
    boosterSize: getGame(row.gameSlug)?.boosterSize ?? { min: 1, max: 99 },
    sets,
    seasonStart: row.startsOn ?? row.seasonCreatedDay,
  };
}

export type AdminBoosterInput = {
  entryId: string;
  setId: string;
  packCount: number;
  cards: BoosterCardLine[];
  photos: NewPhoto[];
  openedOn: string;
  adminNote: string;
  actorId: string;
};

/**
 * Admin wpisuje booster za gracza (zaległy albo gracza bez konta): od razu potwierdzony,
 * bez świadka, karty w kolekcji w tej samej transakcji. Nikt nie wpisuje boostera sobie.
 */
export async function createBoosterByAdmin(db: Db, input: AdminBoosterInput): Promise<string> {
  const target = await adminEntryTarget(db, input.entryId);
  if (!target) throw new BoosterError("no-season");
  await notOwner(db, target.profileId, input.actorId);
  if (!validOpenedOn(input.openedOn, target.seasonStart, warsawToday())) {
    throw new BoosterError("invalid-opened-on");
  }
  const adminNote = input.adminNote.trim().slice(0, 500);
  if (adminNote.length < 3) throw new BoosterError("note-required");
  const lines = validateShape({ ...input }, target, 0);
  await checkCards(db, input.setId, lines);
  return db.transaction(async (tx) => {
    const now = new Date();
    const [row] = await tx
      .insert(boosterOpenings)
      .values({
        entryId: input.entryId,
        setId: input.setId,
        packCount: input.packCount,
        status: "approved",
        openedOn: input.openedOn,
        adminNote,
        addedBy: input.actorId,
        adminId: input.actorId,
        adminAt: now,
      })
      .returning({ id: boosterOpenings.id });
    await tx.insert(boosterCards).values(lines.map((l) => ({ openingId: row.id, ...l })));
    await tx
      .insert(boosterPhotos)
      .values(input.photos.map((p) => ({ openingId: row.id, uploadedBy: input.actorId, ...p })));
    await grantCards(tx, { id: row.id, entryId: input.entryId, cards: lines }, input.actorId);
    await grantOverLimit(
      tx,
      { id: row.id, entryId: input.entryId, seasonId: target.seasonId },
      input.actorId,
    );
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "boosters.admin-add",
      targetType: "booster_opening",
      targetId: row.id,
      after: {
        profileId: target.profileId,
        setId: input.setId,
        packCount: input.packCount,
        cards: totalCards(lines),
        photos: input.photos.length,
        openedOn: input.openedOn,
        note: adminNote,
      },
    });
    return row.id;
  });
}

export type AdminAddedItem = BoosterListItem & {
  seasonId: string;
  addedByNickname: string;
  adminNote: string | null;
};

/** Boostery wpisane przez adminów w sklepach użytkownika, najnowsze na górze (lista do przejrzenia). */
export async function adminAddedBoosters(
  db: Db,
  shops: "all" | string[],
  filter: { query: string; seasonId: string | null },
): Promise<AdminAddedItem[]> {
  if (shops !== "all" && shops.length === 0) return [];
  const rows = await db
    .select({
      id: boosterOpenings.id,
      ownerNickname: profiles.nickname,
      seasonId: seasons.id,
      seasonName: seasons.name,
      leagueName: leagues.name,
      setCode: cardSets.code,
      packCount: boosterOpenings.packCount,
      status: boosterOpenings.status,
      totalCards: sql<number>`coalesce((select sum(${boosterCards.count}) from ${boosterCards} where ${boosterCards.openingId} = ${boosterOpenings.id}), 0)::int`,
      submittedAt: boosterOpenings.submittedAt,
      openedOn: openedDay,
      addedByAdmin: sql<boolean>`true`,
      addedByNickname: sql<string>`(select ${profiles.nickname} from ${profiles} where ${profiles.id} = ${boosterOpenings.addedBy})`,
      adminNote: boosterOpenings.adminNote,
    })
    .from(boosterOpenings)
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(cardSets, eq(cardSets.id, boosterOpenings.setId))
    .where(
      and(
        sql`${boosterOpenings.addedBy} is not null`,
        shops === "all" ? undefined : inArray(leagues.shopId, shops),
        filter.seasonId ? eq(seasons.id, filter.seasonId) : undefined,
        filter.query.trim()
          ? sql`lower(${profiles.nickname}) like ${`%${filter.query.trim().toLowerCase()}%`}`
          : undefined,
      ),
    )
    .orderBy(desc(boosterOpenings.createdAt))
    .limit(200);
  return rows;
}
