// Sezony lig: odczyt dla wszystkich i zapis dla adminów. Każdy zapis trafia do logu zmian.
// Uprawnienia sprawdzają akcje serwera (seasons.manage w sklepie ligi).

import type { BoosterMode } from "@/server/boosters/periods";
import { and, asc, desc, eq, inArray, or, isNull } from "drizzle-orm";

import {
  auditLog,
  cardSets,
  games,
  leagues,
  seasonSets,
  seasonStarters,
  seasons,
  shops,
  starters,
} from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import {
  SUPPORTED_FORMATS,
  availableStarters,
  currentSeason,
  parseDate,
  reasonRequired,
  type SeasonFormat,
  type SeasonStatus,
  type StarterPolicy,
} from "./rules";

export type SeasonErrorCode =
  | "not-found"
  | "name-required"
  | "name-taken"
  | "invalid-dates"
  | "format-unsupported"
  | "open-season-exists"
  | "reason-required"
  | "invalid-sets"
  | "invalid-starters"
  | "invalid-booster-rules";

export class SeasonError extends Error {
  constructor(readonly code: SeasonErrorCode) {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LeagueInfo = {
  id: string;
  slug: string;
  name: string;
  shopId: string;
  shopSlug: string;
  shopName: string;
  gameId: string;
  gameSlug: string;
  gameName: string;
};

const leagueColumns = {
  id: leagues.id,
  slug: leagues.slug,
  name: leagues.name,
  shopId: shops.id,
  shopSlug: shops.slug,
  shopName: shops.name,
  gameId: games.id,
  gameSlug: games.slug,
  gameName: games.name,
};

/** Ligi (domyślnie bez zarchiwizowanych). */
export async function listLeagues(
  db: Db,
  options: { includeArchived?: boolean } = {},
): Promise<LeagueInfo[]> {
  return db
    .select(leagueColumns)
    .from(leagues)
    .innerJoin(shops, eq(shops.id, leagues.shopId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .where(options.includeArchived ? undefined : isNull(leagues.archivedAt))
    .orderBy(asc(games.name), asc(shops.name), asc(leagues.name));
}

export async function getLeague(db: Db, id: string): Promise<LeagueInfo | null> {
  if (!UUID.test(id)) return null;
  const [row] = await db
    .select(leagueColumns)
    .from(leagues)
    .innerJoin(shops, eq(shops.id, leagues.shopId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .where(eq(leagues.id, id));
  return row ?? null;
}

export async function getLeagueBySlug(
  db: Db,
  shopSlug: string,
  leagueSlug: string,
): Promise<LeagueInfo | null> {
  const [row] = await db
    .select(leagueColumns)
    .from(leagues)
    .innerJoin(shops, eq(shops.id, leagues.shopId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .where(and(eq(shops.slug, shopSlug), eq(leagues.slug, leagueSlug)));
  return row ?? null;
}

export type SeasonRow = {
  id: string;
  leagueId: string;
  name: string;
  status: SeasonStatus;
  format: SeasonFormat;
  startsOn: string | null;
  endsOn: string | null;
  starterPolicy: StarterPolicy;
  requireOfficialDeckRules: boolean;
  boosterMode: BoosterMode;
  boosterQty: number;
  boosterEveryWeeks: number;
  rulesMd: string;
  createdAt: Date;
  updatedAt: Date;
};

const seasonColumns = {
  id: seasons.id,
  leagueId: seasons.leagueId,
  name: seasons.name,
  status: seasons.status,
  format: seasons.format,
  startsOn: seasons.startsOn,
  endsOn: seasons.endsOn,
  starterPolicy: seasons.starterPolicy,
  requireOfficialDeckRules: seasons.requireOfficialDeckRules,
  boosterMode: seasons.boosterMode,
  boosterQty: seasons.boosterQty,
  boosterEveryWeeks: seasons.boosterEveryWeeks,
  rulesMd: seasons.rulesMd,
  createdAt: seasons.createdAt,
  updatedAt: seasons.updatedAt,
};

/** Sezony lig (najnowsze pierwsze). */
export async function listSeasons(db: Db, leagueIds: string[]): Promise<SeasonRow[]> {
  if (leagueIds.length === 0) return [];
  return db
    .select(seasonColumns)
    .from(seasons)
    .where(inArray(seasons.leagueId, leagueIds))
    .orderBy(desc(seasons.createdAt));
}

export type StarterChoice = {
  id: string;
  name: string;
  kind: "official" | "custom";
  archived: boolean;
};

export type SeasonDetail = SeasonRow & { setIds: string[]; starterIds: string[] };

export async function getSeason(db: Db, id: string): Promise<SeasonDetail | null> {
  if (!UUID.test(id)) return null;
  const [row] = await db.select(seasonColumns).from(seasons).where(eq(seasons.id, id));
  if (!row) return null;
  const [sets, chosen] = await Promise.all([
    db.select({ id: seasonSets.setId }).from(seasonSets).where(eq(seasonSets.seasonId, id)),
    db
      .select({ id: seasonStarters.starterId })
      .from(seasonStarters)
      .where(eq(seasonStarters.seasonId, id)),
  ]);
  return { ...row, setIds: sets.map((s) => s.id), starterIds: chosen.map((s) => s.id) };
}

/** Dodatki gry ligi, do wyboru w sezonie. */
export async function setsForGame(db: Db, gameId: string) {
  return db
    .select({
      id: cardSets.id,
      code: cardSets.code,
      name: cardSets.name,
      releaseDate: cardSets.releaseDate,
    })
    .from(cardSets)
    .where(eq(cardSets.gameId, gameId))
    .orderBy(asc(cardSets.releaseDate), asc(cardSets.code));
}

/** Talie startowe, których może użyć liga: oficjalne gry i gotowe talie sklepu ligi. */
export async function startersForLeague(db: Db, league: LeagueInfo): Promise<StarterChoice[]> {
  const rows = await db
    .select({
      id: starters.id,
      name: starters.name,
      kind: starters.kind,
      archivedAt: starters.archivedAt,
    })
    .from(starters)
    .where(
      and(
        eq(starters.gameId, league.gameId),
        or(isNull(starters.shopId), eq(starters.shopId, league.shopId)),
      ),
    )
    .orderBy(asc(starters.kind), asc(starters.name));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    archived: r.archivedAt !== null,
  }));
}

export type SaveSeasonInput = {
  id?: string;
  leagueId: string;
  name: string;
  status: SeasonStatus;
  format: SeasonFormat;
  startsOn: string;
  endsOn: string;
  starterPolicy: StarterPolicy;
  requireOfficialDeckRules: boolean;
  boosterMode: BoosterMode;
  boosterQty: number;
  boosterEveryWeeks: number;
  rulesMd: string;
  setIds: string[];
  starterIds: string[];
  reason: string;
  actorId: string | null;
};

function isUniqueViolation(error: unknown, constraint: string): boolean {
  const e = error as {
    code?: string;
    constraint_name?: string;
    cause?: { code?: string; constraint_name?: string };
  };
  const inner = e.cause ?? e;
  return inner.code === "23505" && (inner.constraint_name ?? "").includes(constraint);
}

/** Tworzy albo zmienia sezon. Dodatki i talie są zastępowane w całości. */
export async function saveSeason(db: Db, input: SaveSeasonInput): Promise<string> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new SeasonError("name-required");
  const startsOn = parseDate(input.startsOn);
  const endsOn = parseDate(input.endsOn);
  if (startsOn === undefined || endsOn === undefined) throw new SeasonError("invalid-dates");
  if (startsOn && endsOn && startsOn > endsOn) throw new SeasonError("invalid-dates");
  if (!SUPPORTED_FORMATS.includes(input.format)) throw new SeasonError("format-unsupported");
  if (
    !Number.isInteger(input.boosterQty) ||
    input.boosterQty < 1 ||
    input.boosterQty > 10 ||
    !Number.isInteger(input.boosterEveryWeeks) ||
    input.boosterEveryWeeks < 1 ||
    input.boosterEveryWeeks > 12
  ) {
    throw new SeasonError("invalid-booster-rules");
  }

  const league = await getLeague(db, input.leagueId);
  if (!league) throw new SeasonError("not-found");
  const before = input.id ? await getSeason(db, input.id) : null;
  if (input.id && (!before || before.leagueId !== league.id)) throw new SeasonError("not-found");
  const reason = input.reason.trim();
  if (reasonRequired(before?.status ?? null) && reason.length < 3) {
    throw new SeasonError("reason-required");
  }

  const setIds = [...new Set(input.setIds)];
  const gameSets = new Set((await setsForGame(db, league.gameId)).map((s) => s.id));
  if (!setIds.every((id) => gameSets.has(id))) throw new SeasonError("invalid-sets");

  const starterIds = [...new Set(input.starterIds)];
  const leagueStarters = new Set((await startersForLeague(db, league)).map((s) => s.id));
  if (!starterIds.every((id) => leagueStarters.has(id))) throw new SeasonError("invalid-starters");

  const values = {
    name,
    status: input.status,
    format: input.format,
    startsOn,
    endsOn,
    starterPolicy: input.starterPolicy,
    requireOfficialDeckRules: input.requireOfficialDeckRules,
    boosterMode: input.boosterMode,
    boosterQty: input.boosterQty,
    boosterEveryWeeks: input.boosterEveryWeeks,
    rulesMd: input.rulesMd.slice(0, 20000),
  };

  try {
    return await db.transaction(async (tx) => {
      let seasonId = input.id;
      if (seasonId) {
        await tx
          .update(seasons)
          .set({ ...values, updatedBy: input.actorId, updatedAt: new Date() })
          .where(eq(seasons.id, seasonId));
        await tx.delete(seasonSets).where(eq(seasonSets.seasonId, seasonId));
        await tx.delete(seasonStarters).where(eq(seasonStarters.seasonId, seasonId));
      } else {
        const [row] = await tx
          .insert(seasons)
          .values({
            ...values,
            leagueId: league.id,
            createdBy: input.actorId,
            updatedBy: input.actorId,
          })
          .returning({ id: seasons.id });
        seasonId = row.id;
      }
      if (setIds.length > 0) {
        await tx.insert(seasonSets).values(setIds.map((setId) => ({ seasonId: seasonId!, setId })));
      }
      if (starterIds.length > 0) {
        await tx
          .insert(seasonStarters)
          .values(starterIds.map((starterId) => ({ seasonId: seasonId!, starterId })));
      }
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: before ? "seasons.update" : "seasons.create",
        targetType: "season",
        targetId: seasonId,
        before: before
          ? {
              ...before,
              createdAt: undefined,
              updatedAt: undefined,
            }
          : null,
        after: { ...values, setIds, starterIds, reason: reason || null },
      });
      return seasonId!;
    });
  } catch (error) {
    if (isUniqueViolation(error, "seasons_one_open_per_league")) {
      throw new SeasonError("open-season-exists");
    }
    if (isUniqueViolation(error, "seasons_league_name_key")) throw new SeasonError("name-taken");
    throw error;
  }
}

/** Dane strony ligi dla graczy: bieżący sezon (bez szkiców), jego dodatki i dostępne talie. */
export async function leagueOverview(db: Db, league: LeagueInfo) {
  const all = await listSeasons(db, [league.id]);
  const season = currentSeason(all);
  if (!season) return { season: null, sets: [], starters: [] };
  const detail = (await getSeason(db, season.id))!;
  const [sets, starterChoices] = await Promise.all([
    setsForGame(db, league.gameId),
    startersForLeague(db, league),
  ]);
  const chosenSets = new Set(detail.setIds);
  return {
    season: detail,
    sets: sets.filter((s) => chosenSets.has(s.id)),
    starters: availableStarters(starterChoices, new Set(detail.starterIds), detail.starterPolicy),
  };
}
