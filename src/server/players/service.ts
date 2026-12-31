// Panel → Gracze: lista graczy sklepu i profile graczy bez konta (specyfikacja 12.9, 12.55).
// Profil bez konta należy do sklepu, który go założył (profiles.managed_by_shop_id).
// Uprawnienia (players.manage w sklepie) sprawdzają akcje serwera.

import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import {
  auditLog,
  games,
  leagues,
  playerGameIds,
  profiles,
  seasonEntries,
  seasons,
  starters,
} from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import { normalizeOfficialId, type EntryLevel, type EntryStatus } from "@/server/entries/rules";
import type { SeasonStatus } from "@/server/seasons/rules";
import { cleanNickname } from "./rules";

export type PlayerErrorCode =
  | "not-found"
  | "nickname-length"
  | "nickname-taken"
  | "official-id-required"
  | "official-id-taken"
  | "not-managed"
  | "own-profile"
  | "linked-account";

export class PlayerError extends Error {
  constructor(readonly code: PlayerErrorCode) {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uniqueViolation(error: unknown): string | null {
  const e = error as {
    code?: string;
    constraint_name?: string;
    cause?: { code?: string; constraint_name?: string };
  };
  const inner = e.cause ?? e;
  return inner.code === "23505" ? (inner.constraint_name ?? "") : null;
}

function translateUnique(error: unknown): never {
  const constraint = uniqueViolation(error);
  if (constraint?.includes("profiles_nickname")) throw new PlayerError("nickname-taken");
  if (constraint?.includes("player_game_ids_official")) throw new PlayerError("official-id-taken");
  throw error;
}

export type PlayerListEntry = {
  id: string;
  seasonId: string;
  seasonName: string;
  seasonStatus: SeasonStatus;
  leagueName: string;
  shopId: string;
  gameId: string;
  gameName: string;
  level: EntryLevel;
  status: EntryStatus;
  starterName: string | null;
  addedBy: string | null;
};

export type PlayerListItem = {
  id: string;
  nickname: string;
  noAccount: boolean;
  managedByShopId: string | null;
  /** Admin wymusił zmianę nicku, gracz jeszcze jej nie zrobił (10.6). */
  nicknameChangeRequired: boolean;
  officialIds: {
    gameId: string;
    gameName: string;
    officialId: string;
    officialNick: string | null;
  }[];
  entries: PlayerListEntry[];
};

/**
 * Gracze sklepów: osoby ze zgłoszeniem w sezonie ligi sklepu oraz profile bez konta
 * założone przez sklep. Profili testowych bez zgłoszeń nie pokazujemy.
 */
export async function listPlayers(db: Db, shopIds: "all" | string[]): Promise<PlayerListItem[]> {
  if (shopIds !== "all" && shopIds.length === 0) return [];
  const shopFilter = shopIds === "all" ? undefined : inArray(leagues.shopId, shopIds);

  const entryRows = await db
    .select({
      id: seasonEntries.id,
      profileId: seasonEntries.profileId,
      seasonId: seasons.id,
      seasonName: seasons.name,
      seasonStatus: seasons.status,
      leagueName: leagues.name,
      shopId: leagues.shopId,
      gameId: games.id,
      gameName: games.name,
      level: seasonEntries.level,
      status: seasonEntries.status,
      starterName: starters.name,
      addedBy: seasonEntries.addedBy,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(games, eq(games.id, leagues.gameId))
    .leftJoin(starters, eq(starters.id, seasonEntries.starterId))
    .where(shopFilter)
    .orderBy(asc(seasonEntries.createdAt));

  const adders = new Set(entryRows.map((e) => e.addedBy).filter((v): v is string => Boolean(v)));
  const entryProfileIds = [...new Set(entryRows.map((e) => e.profileId))];

  const managedFilter =
    shopIds === "all"
      ? sql`${profiles.managedByShopId} is not null`
      : inArray(profiles.managedByShopId, shopIds);
  const people = await db
    .select({
      id: profiles.id,
      nickname: profiles.nickname,
      authUserId: profiles.authUserId,
      managedByShopId: profiles.managedByShopId,
      nicknameChangeRequired: profiles.nicknameChangeRequired,
    })
    .from(profiles)
    .where(
      entryProfileIds.length > 0
        ? or(inArray(profiles.id, entryProfileIds), managedFilter)
        : managedFilter,
    )
    .orderBy(asc(sql`lower(${profiles.nickname})`));

  const ids = people.map((p) => p.id);
  const officialRows =
    ids.length === 0
      ? []
      : await db
          .select({
            profileId: playerGameIds.profileId,
            gameId: games.id,
            gameName: games.name,
            officialId: playerGameIds.officialId,
            officialNick: playerGameIds.officialNick,
          })
          .from(playerGameIds)
          .innerJoin(games, eq(games.id, playerGameIds.gameId))
          .where(inArray(playerGameIds.profileId, ids));

  const adderNames = new Map<string, string>();
  if (adders.size > 0) {
    const rows = await db
      .select({ id: profiles.id, nickname: profiles.nickname })
      .from(profiles)
      .where(inArray(profiles.id, [...adders]));
    for (const r of rows) adderNames.set(r.id, r.nickname);
  }

  return people.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    noAccount: p.managedByShopId !== null && p.authUserId === null,
    managedByShopId: p.managedByShopId,
    nicknameChangeRequired: p.nicknameChangeRequired,
    officialIds: officialRows
      .filter((o) => o.profileId === p.id)
      .map(({ gameId, gameName, officialId, officialNick }) => ({
        gameId,
        gameName,
        officialId,
        officialNick,
      })),
    entries: entryRows
      .filter((e) => e.profileId === p.id)
      .map((e) => ({
        id: e.id,
        seasonId: e.seasonId,
        seasonName: e.seasonName,
        seasonStatus: e.seasonStatus,
        leagueName: e.leagueName,
        shopId: e.shopId,
        gameId: e.gameId,
        gameName: e.gameName,
        level: e.level,
        status: e.status,
        starterName: e.starterName,
        addedBy: e.addedBy ? (adderNames.get(e.addedBy) ?? null) : null,
      })),
  }));
}

/** Sezony sklepów, do których można dodać gracza (zapisy albo trwa). */
export async function openSeasons(db: Db, shopIds: "all" | string[]) {
  if (shopIds !== "all" && shopIds.length === 0) return [];
  return db
    .select({
      id: seasons.id,
      name: seasons.name,
      status: seasons.status,
      leagueName: leagues.name,
      shopId: leagues.shopId,
      gameId: leagues.gameId,
    })
    .from(seasons)
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(
      and(
        inArray(seasons.status, ["registration", "active"]),
        isNull(leagues.archivedAt),
        shopIds === "all" ? undefined : inArray(leagues.shopId, shopIds),
      ),
    )
    .orderBy(asc(leagues.name), asc(seasons.name));
}

/** Wszystkie sezony sklepów (do filtra listy). */
export async function shopSeasons(db: Db, shopIds: "all" | string[]) {
  if (shopIds !== "all" && shopIds.length === 0) return [];
  return db
    .select({ id: seasons.id, name: seasons.name, leagueName: leagues.name })
    .from(seasons)
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(shopIds === "all" ? undefined : inArray(leagues.shopId, shopIds))
    .orderBy(asc(leagues.name), asc(seasons.name));
}

/** Sklep, który zarządza profilem bez konta, albo null (konto albo brak profilu). */
export async function managedShop(db: Db, profileId: string): Promise<string | null> {
  if (!UUID.test(profileId)) return null;
  const [row] = await db
    .select({ shopId: profiles.managedByShopId, authUserId: profiles.authUserId })
    .from(profiles)
    .where(eq(profiles.id, profileId));
  return row && !row.authUserId ? row.shopId : null;
}

export async function createPlayer(
  db: Db,
  input: {
    shopId: string;
    gameId: string;
    nickname: string;
    officialId: string;
    officialNick: string;
    actorId: string;
  },
): Promise<string> {
  const nickname = cleanNickname(input.nickname);
  if (!nickname) throw new PlayerError("nickname-length");
  const officialId = normalizeOfficialId(input.officialId);
  if (!officialId) throw new PlayerError("official-id-required");
  if (!UUID.test(input.shopId) || !UUID.test(input.gameId)) throw new PlayerError("not-found");
  const officialNick = input.officialNick.trim().slice(0, 40) || null;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(profiles)
        .values({ nickname, managedByShopId: input.shopId, createdBy: input.actorId })
        .returning({ id: profiles.id });
      await tx
        .insert(playerGameIds)
        .values({ profileId: row.id, gameId: input.gameId, officialId, officialNick });
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: "players.create",
        targetType: "profile",
        targetId: row.id,
        after: { nickname, shopId: input.shopId, gameId: input.gameId, officialId, officialNick },
      });
      return row.id;
    });
  } catch (error) {
    translateUnique(error);
  }
}

/** Zmiana nicku albo ID z oficjalnej aplikacji w profilu bez konta. */
export async function updatePlayer(
  db: Db,
  input: {
    profileId: string;
    nickname: string;
    gameId: string;
    officialId: string;
    officialNick: string;
    actorId: string;
  },
) {
  const nickname = cleanNickname(input.nickname);
  if (!nickname) throw new PlayerError("nickname-length");
  const officialId = normalizeOfficialId(input.officialId);
  if (input.gameId && !officialId) throw new PlayerError("official-id-required");
  const officialNick = input.officialNick.trim().slice(0, 40) || null;
  try {
    await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ nickname: profiles.nickname, authUserId: profiles.authUserId })
        .from(profiles)
        .where(eq(profiles.id, input.profileId));
      if (!before) throw new PlayerError("not-found");
      if (before.authUserId) throw new PlayerError("not-managed");
      const [beforeId] = input.gameId
        ? await tx
            .select({
              officialId: playerGameIds.officialId,
              officialNick: playerGameIds.officialNick,
            })
            .from(playerGameIds)
            .where(
              and(
                eq(playerGameIds.profileId, input.profileId),
                eq(playerGameIds.gameId, input.gameId),
              ),
            )
        : [];
      await tx.update(profiles).set({ nickname }).where(eq(profiles.id, input.profileId));
      if (input.gameId && officialId) {
        await tx
          .insert(playerGameIds)
          .values({ profileId: input.profileId, gameId: input.gameId, officialId, officialNick })
          .onConflictDoUpdate({
            target: [playerGameIds.profileId, playerGameIds.gameId],
            set: { officialId, officialNick, updatedAt: new Date() },
          });
      }
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: "players.update",
        targetType: "profile",
        targetId: input.profileId,
        before: { nickname: before.nickname, ...(beforeId ?? {}) },
        after: {
          nickname,
          ...(input.gameId ? { gameId: input.gameId, officialId, officialNick } : {}),
        },
      });
    });
  } catch (error) {
    if (error instanceof PlayerError) throw error;
    translateUnique(error);
  }
}
