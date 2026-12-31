// Zgłoszenia do sezonu: składanie przez gracza i decyzje adminów.
// Każda zmiana trafia do logu zmian. Uprawnienia sprawdzają akcje serwera,
// a zakaz zatwierdzania własnego zgłoszenia pilnuje też ten serwis.

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import {
  auditLog,
  collectionGrants,
  leagues,
  playerGameIds,
  profiles,
  seasonEntries,
  seasons,
  shopTermsAcceptances,
  shops,
  starterCards,
  starters,
} from "@/db/schema";
import { notSamePerson, ownershipConflict } from "@/server/accounts/links";
import { SettingsError, writeOwnGameIds } from "@/server/accounts/settings";
import type { Db } from "@/server/card-import/repository";
import { availableStarters, type SeasonStatus } from "@/server/seasons/rules";
import { getLeague, getSeason, startersForLeague, type LeagueInfo } from "@/server/seasons/service";
import {
  canChooseStarter,
  canSubmit,
  entriesOpen,
  normalizeOfficialId,
  type EntryLevel,
  type EntryStatus,
  type StarterChoiceStatus,
} from "./rules";

export type EntryErrorCode =
  | "not-found"
  | "closed"
  | "already-entered"
  | "official-id-required"
  | "official-id-taken"
  | "invalid-starter"
  | "terms-required"
  | "spectator-confirm"
  | "own-entry"
  | "linked-account"
  | "wrong-state"
  | "note-required"
  | "starter-required"
  | "not-managed"
  | "official-id-locked";

export class EntryError extends Error {
  constructor(readonly code: EntryErrorCode) {
    super(code);
  }
}

/** Nikt nie decyduje o własnym zgłoszeniu, także z konta powiązanego (12.63). */
async function notOwnEntry(db: Db, ownerId: string, actorId: string) {
  const conflict = await ownershipConflict(db, actorId, ownerId);
  if (conflict) throw new EntryError(conflict === "own" ? "own-entry" : "linked-account");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type EntryRow = {
  id: string;
  seasonId: string;
  profileId: string;
  nickname: string;
  level: EntryLevel;
  status: EntryStatus;
  starterId: string | null;
  starterName: string | null;
  starterStatus: StarterChoiceStatus;
  starterNote: string | null;
  decisionNote: string | null;
  officialId: string | null;
  officialNick: string | null;
  seenAt: Date | null;
  addedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function entryQuery(db: Db) {
  return db
    .select({
      id: seasonEntries.id,
      seasonId: seasonEntries.seasonId,
      profileId: seasonEntries.profileId,
      nickname: profiles.nickname,
      level: seasonEntries.level,
      status: seasonEntries.status,
      starterId: seasonEntries.starterId,
      starterName: starters.name,
      starterStatus: seasonEntries.starterStatus,
      starterNote: seasonEntries.starterNote,
      decisionNote: seasonEntries.decisionNote,
      officialId: playerGameIds.officialId,
      officialNick: playerGameIds.officialNick,
      seenAt: seasonEntries.seenAt,
      addedBy: seasonEntries.addedBy,
      createdAt: seasonEntries.createdAt,
      updatedAt: seasonEntries.updatedAt,
    })
    .from(seasonEntries)
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .leftJoin(starters, eq(starters.id, seasonEntries.starterId))
    .leftJoin(
      playerGameIds,
      and(
        eq(playerGameIds.profileId, seasonEntries.profileId),
        eq(playerGameIds.gameId, leagues.gameId),
      ),
    );
}

export async function getEntry(db: Db, id: string): Promise<EntryRow | null> {
  if (!UUID.test(id)) return null;
  const [row] = await entryQuery(db).where(eq(seasonEntries.id, id));
  return row ?? null;
}

export async function getMyEntry(
  db: Db,
  seasonId: string,
  profileId: string,
): Promise<EntryRow | null> {
  const [row] = await entryQuery(db).where(
    and(eq(seasonEntries.seasonId, seasonId), eq(seasonEntries.profileId, profileId)),
  );
  return row ?? null;
}

export async function listEntries(db: Db, seasonIds: string[]): Promise<EntryRow[]> {
  if (seasonIds.length === 0) return [];
  return entryQuery(db)
    .where(inArray(seasonEntries.seasonId, seasonIds))
    .orderBy(asc(seasonEntries.createdAt));
}

/** ID z oficjalnej aplikacji zapisane dla gracza w grze (do podpowiedzi w formularzu). */
export async function getOfficialId(db: Db, profileId: string, gameId: string) {
  const [row] = await db
    .select({ officialId: playerGameIds.officialId, officialNick: playerGameIds.officialNick })
    .from(playerGameIds)
    .where(and(eq(playerGameIds.profileId, profileId), eq(playerGameIds.gameId, gameId)));
  return row ?? null;
}

/** Regulamin sklepu i to, czy gracz zaakceptował jego aktualną wersję. */
export async function shopTermsFor(db: Db, shopId: string, profileId: string | null) {
  const [shop] = await db
    .select({ termsMd: shops.termsMd, termsUpdatedAt: shops.termsUpdatedAt })
    .from(shops)
    .where(eq(shops.id, shopId));
  const termsMd = shop?.termsMd.trim() ?? "";
  if (!termsMd || !shop?.termsUpdatedAt) return { termsMd: "", version: null, accepted: true };
  if (!profileId) return { termsMd, version: shop.termsUpdatedAt, accepted: false };
  const [acceptance] = await db
    .select({ id: shopTermsAcceptances.id })
    .from(shopTermsAcceptances)
    .where(
      and(
        eq(shopTermsAcceptances.profileId, profileId),
        eq(shopTermsAcceptances.shopId, shopId),
        eq(shopTermsAcceptances.termsVersion, shop.termsUpdatedAt),
      ),
    );
  return { termsMd, version: shop.termsUpdatedAt, accepted: Boolean(acceptance) };
}

/** Talie dostępne w sezonie (wybrane, zgodne z zasadą, niezarchiwizowane), z nazwami. */
export async function seasonStarterOptions(db: Db, seasonId: string) {
  const season = await getSeason(db, seasonId);
  if (!season) return [];
  const league = await getLeague(db, season.leagueId);
  if (!league) return [];
  const options = await startersForLeague(db, league);
  return availableStarters(options, new Set(season.starterIds), season.starterPolicy).map((s) => ({
    id: s.id,
    name: s.name,
  }));
}

async function seasonStarterIds(db: Db, seasonId: string, league: LeagueInfo) {
  const season = await getSeason(db, seasonId);
  if (!season) return new Set<string>();
  const options = await startersForLeague(db, league);
  return new Set(
    availableStarters(options, new Set(season.starterIds), season.starterPolicy).map((s) => s.id),
  );
}

async function seasonWithLeague(db: Db, seasonId: string) {
  const season = await getSeason(db, seasonId);
  if (!season) throw new EntryError("not-found");
  const league = await getLeague(db, season.leagueId);
  if (!league) throw new EntryError("not-found");
  return { season, league };
}

function isUnique(error: unknown, constraint: string) {
  const e = error as {
    code?: string;
    constraint_name?: string;
    cause?: { code?: string; constraint_name?: string };
  };
  const inner = e.cause ?? e;
  return inner.code === "23505" && (inner.constraint_name ?? "").includes(constraint);
}

export type SubmitEntryInput = {
  seasonId: string;
  profileId: string;
  role: "player" | "spectator";
  officialId: string;
  officialNick: string;
  starterId: string | null;
  acceptTerms: boolean;
  spectatorConfirmed: boolean;
};

/**
 * Zgłoszenie gracza albo widza. Widz jest zatwierdzony od razu (nie gra i nie dostaje kart),
 * a admin dostaje powiadomienie w Panelu. Gracz czeka na zatwierdzenie.
 */
export async function submitEntry(db: Db, input: SubmitEntryInput): Promise<string> {
  const { season, league } = await seasonWithLeague(db, input.seasonId);
  if (!entriesOpen(season.status)) throw new EntryError("closed");

  const existing = await getMyEntry(db, season.id, input.profileId);
  if (!canSubmit(existing)) throw new EntryError("already-entered");

  const spectator = input.role === "spectator";
  if (spectator && !input.spectatorConfirmed) throw new EntryError("spectator-confirm");
  const officialId = normalizeOfficialId(input.officialId);
  if (!spectator && !officialId) throw new EntryError("official-id-required");
  const officialNick = input.officialNick.trim().slice(0, 40) || null;

  let starterId: string | null = null;
  if (!spectator && input.starterId) {
    if (!(await seasonStarterIds(db, season.id, league)).has(input.starterId)) {
      throw new EntryError("invalid-starter");
    }
    starterId = input.starterId;
  }

  const terms = await shopTermsFor(db, league.shopId, input.profileId);
  if (!terms.accepted && !input.acceptTerms) throw new EntryError("terms-required");

  try {
    return await db.transaction(async (tx) => {
      if (officialId) {
        // Ta sama zasada co w Koncie → Moje gry: zmiana ID raz na sezon gry (10.6)
        await writeOwnGameIds(tx, {
          profileId: input.profileId,
          gameId: league.gameId,
          officialId,
          officialNick,
        });
      }
      if (!terms.accepted && terms.version) {
        await tx
          .insert(shopTermsAcceptances)
          .values({
            profileId: input.profileId,
            shopId: league.shopId,
            termsVersion: terms.version,
          })
          .onConflictDoNothing();
      }

      const now = new Date();
      const values = {
        level: (spectator ? "spectator" : "candidate") as EntryLevel,
        status: (spectator ? "approved" : "pending") as EntryStatus,
        decidedBy: null,
        decidedAt: spectator ? now : null,
        decisionNote: null,
        starterId,
        starterStatus: (starterId ? "pending" : "none") as StarterChoiceStatus,
        starterDecidedBy: null,
        starterDecidedAt: null,
        starterNote: null,
        seenAt: null,
        updatedAt: now,
      };
      let entryId: string;
      if (existing) {
        await tx.update(seasonEntries).set(values).where(eq(seasonEntries.id, existing.id));
        entryId = existing.id;
      } else {
        const [row] = await tx
          .insert(seasonEntries)
          .values({ ...values, seasonId: season.id, profileId: input.profileId })
          .returning({ id: seasonEntries.id });
        entryId = row.id;
      }
      await tx.insert(auditLog).values({
        actorId: input.profileId,
        action: spectator ? "entries.spectator" : "entries.submit",
        targetType: "season_entry",
        targetId: entryId,
        after: { seasonId: season.id, level: values.level, starterId, officialId },
      });
      return entryId;
    });
  } catch (error) {
    if (isUnique(error, "player_game_ids_official_key")) throw new EntryError("official-id-taken");
    if (error instanceof SettingsError && error.code === "game-ids-locked") {
      throw new EntryError("official-id-locked");
    }
    throw error;
  }
}

export type AddEntryInput = {
  seasonId: string;
  profileId: string;
  starterId: string;
  officialId: string;
  actorId: string;
};

/**
 * Admin dodaje gracza bez konta do sezonu (Panel → Gracze). Gracz jest od razu zatwierdzony
 * razem z talią startową, a kolekcja powstaje w tej samej transakcji. Profil musi należeć
 * do sklepu ligi. Regulaminu nie akceptuje się za gracza: informuje go sklep (12.9).
 */
export async function addEntryByAdmin(db: Db, input: AddEntryInput): Promise<string> {
  const { season, league } = await seasonWithLeague(db, input.seasonId);
  if (!entriesOpen(season.status)) throw new EntryError("closed");
  await notOwnEntry(db, input.profileId, input.actorId);

  const [profile] = await db
    .select({ managedByShopId: profiles.managedByShopId, authUserId: profiles.authUserId })
    .from(profiles)
    .where(eq(profiles.id, input.profileId));
  if (!profile) throw new EntryError("not-found");
  if (profile.authUserId || profile.managedByShopId !== league.shopId) {
    throw new EntryError("not-managed");
  }

  const existing = await getMyEntry(db, season.id, input.profileId);
  if (!canSubmit(existing)) throw new EntryError("already-entered");
  if (!input.starterId) throw new EntryError("starter-required");
  if (!(await seasonStarterIds(db, season.id, league)).has(input.starterId)) {
    throw new EntryError("invalid-starter");
  }
  const officialId =
    normalizeOfficialId(input.officialId) ??
    (await getOfficialId(db, input.profileId, league.gameId))?.officialId ??
    null;
  if (!officialId) throw new EntryError("official-id-required");

  try {
    return await db.transaction(async (tx) => {
      await tx
        .insert(playerGameIds)
        .values({ profileId: input.profileId, gameId: league.gameId, officialId })
        .onConflictDoUpdate({
          target: [playerGameIds.profileId, playerGameIds.gameId],
          set: { officialId, updatedAt: new Date() },
        });
      const now = new Date();
      const values = {
        level: "candidate" as EntryLevel,
        status: "approved" as EntryStatus,
        decidedBy: input.actorId,
        decidedAt: now,
        decisionNote: null,
        starterId: input.starterId,
        starterStatus: "pending" as StarterChoiceStatus,
        starterDecidedBy: null,
        starterDecidedAt: null,
        starterNote: null,
        seenAt: now,
        addedBy: input.actorId,
        updatedAt: now,
      };
      let entryId: string;
      if (existing) {
        await tx.update(seasonEntries).set(values).where(eq(seasonEntries.id, existing.id));
        entryId = existing.id;
      } else {
        const [row] = await tx
          .insert(seasonEntries)
          .values({ ...values, seasonId: season.id, profileId: input.profileId })
          .returning({ id: seasonEntries.id });
        entryId = row.id;
      }
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: "entries.add-by-admin",
        targetType: "season_entry",
        targetId: entryId,
        after: {
          seasonId: season.id,
          profileId: input.profileId,
          starterId: input.starterId,
          officialId,
        },
      });
      await approveStarterTx(tx, { id: entryId, starterId: input.starterId }, input.actorId);
      return entryId;
    });
  } catch (error) {
    if (isUnique(error, "player_game_ids_official_key")) throw new EntryError("official-id-taken");
    throw error;
  }
}

/** Gracz wycofuje zgłoszenie, póki czeka na zatwierdzenie. */
export async function withdrawEntry(db: Db, params: { entryId: string; profileId: string }) {
  const entry = await getEntry(db, params.entryId);
  if (!entry || entry.profileId !== params.profileId) throw new EntryError("not-found");
  if (entry.status !== "pending") throw new EntryError("wrong-state");
  await db.transaction(async (tx) => {
    await tx
      .update(seasonEntries)
      .set({ status: "withdrawn", updatedAt: new Date() })
      .where(eq(seasonEntries.id, entry.id));
    await tx.insert(auditLog).values({
      actorId: params.profileId,
      action: "entries.withdraw",
      targetType: "season_entry",
      targetId: entry.id,
    });
  });
}

/** Zatwierdzony kandydat wybiera talię (później albo po odesłaniu wyboru). */
export async function chooseStarter(
  db: Db,
  params: { entryId: string; profileId: string; starterId: string },
) {
  const entry = await getEntry(db, params.entryId);
  if (!entry || entry.profileId !== params.profileId) throw new EntryError("not-found");
  if (!canChooseStarter(entry)) throw new EntryError("wrong-state");
  const { season, league } = await seasonWithLeague(db, entry.seasonId);
  if (!entriesOpen(season.status)) throw new EntryError("closed");
  if (!(await seasonStarterIds(db, season.id, league)).has(params.starterId)) {
    throw new EntryError("invalid-starter");
  }
  await db.transaction(async (tx) => {
    await tx
      .update(seasonEntries)
      .set({
        starterId: params.starterId,
        starterStatus: "pending",
        starterNote: null,
        updatedAt: new Date(),
      })
      .where(eq(seasonEntries.id, entry.id));
    await tx.insert(auditLog).values({
      actorId: params.profileId,
      action: "entries.choose-starter",
      targetType: "season_entry",
      targetId: entry.id,
      after: { starterId: params.starterId },
    });
  });
}

/** Sklep, w którym leży zgłoszenie: do sprawdzenia uprawnień w akcji serwera. */
export async function entryShop(
  db: Db,
  entryId: string,
): Promise<{ shopId: string; seasonStatus: SeasonStatus } | null> {
  if (!UUID.test(entryId)) return null;
  const [row] = await db
    .select({ shopId: leagues.shopId, seasonStatus: seasons.status })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(eq(seasonEntries.id, entryId));
  return row ?? null;
}

async function loadForDecision(db: Db, entryId: string, actorId: string) {
  const entry = await getEntry(db, entryId);
  if (!entry) throw new EntryError("not-found");
  // Nikt, również admin, nie zatwierdza własnego zgłoszenia.
  await notOwnEntry(db, entry.profileId, actorId);
  return entry;
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Zatwierdza talię: kopia składu trafia do kolekcji, kandydat staje się graczem. */
async function approveStarterTx(
  tx: Tx,
  entry: Pick<EntryRow, "id" | "starterId">,
  actorId: string,
) {
  if (!entry.starterId) throw new EntryError("wrong-state");
  const cardsOfStarter = await tx
    .select({ cardId: starterCards.cardId, count: starterCards.count })
    .from(starterCards)
    .where(eq(starterCards.starterId, entry.starterId));
  if (cardsOfStarter.length > 0) {
    await tx.insert(collectionGrants).values(
      cardsOfStarter.map((c) => ({
        entryId: entry.id,
        cardId: c.cardId,
        count: c.count,
        source: "starter" as const,
        sourceId: entry.starterId,
        createdBy: actorId,
      })),
    );
  }
  await tx
    .update(seasonEntries)
    .set({
      level: "player",
      starterStatus: "approved",
      starterDecidedBy: actorId,
      starterDecidedAt: new Date(),
      starterNote: null,
      updatedAt: new Date(),
    })
    .where(eq(seasonEntries.id, entry.id));
  await tx.insert(auditLog).values({
    actorId,
    action: "entries.approve-starter",
    targetType: "season_entry",
    targetId: entry.id,
    after: { starterId: entry.starterId, cards: cardsOfStarter.reduce((s, c) => s + c.count, 0) },
  });
}

/** Zatwierdza gracza, opcjonalnie razem z wybraną talią. */
export async function approveEntry(
  db: Db,
  params: { entryId: string; actorId: string; withStarter: boolean },
) {
  const entry = await loadForDecision(db, params.entryId, params.actorId);
  if (entry.status !== "pending") throw new EntryError("wrong-state");
  await db.transaction(async (tx) => {
    await tx
      .update(seasonEntries)
      .set({
        status: "approved",
        decidedBy: params.actorId,
        decidedAt: new Date(),
        decisionNote: null,
        updatedAt: new Date(),
      })
      .where(eq(seasonEntries.id, entry.id));
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "entries.approve",
      targetType: "season_entry",
      targetId: entry.id,
    });
    if (params.withStarter && entry.starterStatus === "pending") {
      await approveStarterTx(tx, entry, params.actorId);
    }
  });
}

export async function rejectEntry(
  db: Db,
  params: { entryId: string; actorId: string; note: string },
) {
  const entry = await loadForDecision(db, params.entryId, params.actorId);
  if (entry.status !== "pending") throw new EntryError("wrong-state");
  const note = params.note.trim();
  if (note.length < 3) throw new EntryError("note-required");
  await db.transaction(async (tx) => {
    await tx
      .update(seasonEntries)
      .set({
        status: "rejected",
        decidedBy: params.actorId,
        decidedAt: new Date(),
        decisionNote: note.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(eq(seasonEntries.id, entry.id));
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "entries.reject",
      targetType: "season_entry",
      targetId: entry.id,
      after: { note },
    });
  });
}

/** Zatwierdza talię już zatwierdzonego kandydata. */
export async function approveStarter(db: Db, params: { entryId: string; actorId: string }) {
  const entry = await loadForDecision(db, params.entryId, params.actorId);
  if (entry.status !== "approved" || entry.starterStatus !== "pending") {
    throw new EntryError("wrong-state");
  }
  await db.transaction((tx) => approveStarterTx(tx, entry, params.actorId));
}

/** Odsyła wybór talii z komentarzem: gracz wybiera jeszcze raz. */
export async function returnStarter(
  db: Db,
  params: { entryId: string; actorId: string; note: string },
) {
  const entry = await loadForDecision(db, params.entryId, params.actorId);
  if (
    entry.starterStatus !== "pending" ||
    entry.status === "rejected" ||
    entry.status === "withdrawn"
  ) {
    throw new EntryError("wrong-state");
  }
  const note = params.note.trim();
  if (note.length < 3) throw new EntryError("note-required");
  await db.transaction(async (tx) => {
    await tx
      .update(seasonEntries)
      .set({
        starterStatus: "returned",
        starterDecidedBy: params.actorId,
        starterDecidedAt: new Date(),
        starterNote: note.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(eq(seasonEntries.id, entry.id));
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "entries.return-starter",
      targetType: "season_entry",
      targetId: entry.id,
      after: { note },
    });
  });
}

/** Oznacza nowych widzów jako widzianych przez admina (powiadomienie znika). */
export async function markSpectatorsSeen(db: Db, params: { entryIds: string[]; actorId: string }) {
  const ids = params.entryIds.filter((id) => UUID.test(id));
  if (ids.length === 0) return;
  await db
    .update(seasonEntries)
    .set({ seenAt: new Date() })
    .where(
      and(
        inArray(seasonEntries.id, ids),
        eq(seasonEntries.level, "spectator"),
        isNull(seasonEntries.seenAt),
      ),
    );
}

const SPECTATOR_DAYS = 14;

/**
 * Sprawy do załatwienia w sklepach admina (licznik przy zakładce Panel):
 * zgłoszenia i talie czekające na decyzję oraz nowi widzowie z ostatnich 14 dni.
 * Własne zgłoszenia admina się nie liczą, bo zatwierdza je ktoś inny.
 */
export async function pendingCounts(db: Db, shopIds: "all" | string[], actorId: string) {
  if (shopIds !== "all" && shopIds.length === 0) return { entries: 0, starters: 0, spectators: 0 };
  const since = new Date(Date.now() - SPECTATOR_DAYS * 24 * 60 * 60 * 1000);
  const shopFilter = shopIds === "all" ? undefined : inArray(leagues.shopId, shopIds);
  const [row] = await db
    .select({
      entries: sql<number>`count(*) filter (where ${seasonEntries.status} = 'pending')::int`,
      starters: sql<number>`count(*) filter (where ${seasonEntries.status} = 'approved' and ${seasonEntries.starterStatus} = 'pending')::int`,
      spectators: sql<number>`count(*) filter (where ${seasonEntries.level} = 'spectator' and ${seasonEntries.seenAt} is null and ${seasonEntries.createdAt} >= ${since.toISOString()}::timestamptz)::int`,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(
      and(
        inArray(seasons.status, ["registration", "active"]),
        notSamePerson(seasonEntries.profileId, actorId),
        shopFilter,
      ),
    );
  return row ?? { entries: 0, starters: 0, spectators: 0 };
}

/** Nowi widzowie (niewidziani, z ostatnich 14 dni) w podanych sezonach. */
export function isNewSpectator(entry: EntryRow): boolean {
  const since = Date.now() - SPECTATOR_DAYS * 24 * 60 * 60 * 1000;
  return entry.level === "spectator" && !entry.seenAt && entry.createdAt.getTime() >= since;
}

/** Zapisuje regulamin sklepu. Zmiana treści to nowa wersja (gracze akceptują ją ponownie). */
export async function saveShopTerms(
  db: Db,
  params: { shopId: string; termsMd: string; actorId: string },
) {
  const termsMd = params.termsMd.slice(0, 20000);
  const [shop] = await db
    .select({ termsMd: shops.termsMd })
    .from(shops)
    .where(eq(shops.id, params.shopId));
  if (!shop) throw new EntryError("not-found");
  if (shop.termsMd === termsMd) return;
  await db.transaction(async (tx) => {
    await tx
      .update(shops)
      .set({ termsMd, termsUpdatedAt: termsMd.trim() ? new Date() : null })
      .where(eq(shops.id, params.shopId));
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "shops.terms",
      targetType: "shop",
      targetId: params.shopId,
      before: { termsMd: shop.termsMd },
      after: { termsMd },
    });
  });
}

export async function listShopsWithTerms(db: Db) {
  return db
    .select({
      id: shops.id,
      name: shops.name,
      termsMd: shops.termsMd,
      termsUpdatedAt: shops.termsUpdatedAt,
    })
    .from(shops)
    .orderBy(asc(shops.name));
}
