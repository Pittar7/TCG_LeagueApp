// Panel → Logi (specyfikacja 12.68, 12.70): odczyt dziennika zmian z filtrami.
// Tylko admin główny (uprawnienie logs.view sprawdza strona).

import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";

import {
  accountLinks,
  auditLog,
  boosterGrants,
  boosterOpenings,
  boosterRequests,
  cardRules,
  cardSets,
  cards,
  games,
  leagues,
  profiles,
  roleGrants,
  seasonEntries,
  seasons,
  shops,
  starters,
  tournaments,
} from "@/db/schema";
import type { Db } from "@/server/card-import/repository";
import {
  changesOf,
  groupOf,
  groupPrefixes,
  type Change,
  type LogFilters,
  type LogGroup,
} from "./rules";

export const LOG_PAGE_SIZE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LogRow = {
  id: number;
  createdAt: Date;
  actor: string | null;
  action: string;
  group: LogGroup | null;
  /** Czego dotyczy wpis, gotowy tekst (np. „Kasia B · Liga EoA: Sezon testowy”). */
  target: string | null;
  /** Rola przy wpisach o rolach (do przetłumaczenia na stronie). */
  role: string | null;
  changes: Change[];
};

export type LogPage = {
  rows: LogRow[];
  hasMore: boolean;
  playerId: string | null;
  playerMissing: boolean;
};

/** Profil po nicku (bez względu na wielkość liter) albo null. */
async function profileByNickname(db: Db, nickname: string): Promise<string | null> {
  const [row] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(sql`lower(${profiles.nickname}) = lower(${nickname})`);
  return row?.id ?? null;
}

// Wpisy, które dotyczą gracza: jego profil, zgłoszenia, boostery, dodatkowe boostery, prośby,
// role i powiązania kont
function aboutPlayer(playerId: string): SQL {
  return sql`(
    (${auditLog.targetType} = 'profile' and ${auditLog.targetId} = ${playerId})
    or (${auditLog.targetType} = 'season_entry' and ${auditLog.targetId} in
      (select id::text from season_entries where profile_id = ${playerId}))
    or (${auditLog.targetType} = 'booster_opening' and ${auditLog.targetId} in
      (select o.id::text from booster_openings o join season_entries e on e.id = o.entry_id
       where e.profile_id = ${playerId}))
    or (${auditLog.targetType} = 'booster_grant' and ${auditLog.targetId} in
      (select g.id::text from booster_grants g join season_entries e on e.id = g.entry_id
       where e.profile_id = ${playerId}))
    or (${auditLog.targetType} = 'booster_request' and ${auditLog.targetId} in
      (select r.id::text from booster_requests r join season_entries e on e.id = r.entry_id
       where e.profile_id = ${playerId}))
    or (${auditLog.targetType} = 'role_grant' and ${auditLog.targetId} in
      (select id::text from role_grants where profile_id = ${playerId}))
    or (${auditLog.targetType} = 'account_link' and ${auditLog.targetId} in
      (select id::text from account_links where profile_low = ${playerId} or profile_high = ${playerId}))
  )`;
}

const warsawDayStart = (date: string) =>
  sql`(${date}::date::timestamp at time zone 'Europe/Warsaw')`;

export async function queryLogs(db: Db, filters: LogFilters): Promise<LogPage> {
  const conditions: SQL[] = [];
  let playerId: string | null = null;

  if (filters.from) conditions.push(sql`${auditLog.createdAt} >= ${warsawDayStart(filters.from)}`);
  if (filters.to) {
    conditions.push(sql`${auditLog.createdAt} < ${warsawDayStart(filters.to)} + interval '1 day'`);
  }
  if (filters.group) {
    const prefixes = groupPrefixes(filters.group);
    conditions.push(
      sql`(${sql.join(
        prefixes.map((p) => sql`${auditLog.action} like ${`${p}%`}`),
        sql` or `,
      )})`,
    );
  }
  if (filters.actor) {
    const actorId = await profileByNickname(db, filters.actor);
    if (!actorId) return { rows: [], hasMore: false, playerId: null, playerMissing: false };
    conditions.push(eq(auditLog.actorId, actorId));
  }
  if (filters.player) {
    playerId = await profileByNickname(db, filters.player);
    if (!playerId) return { rows: [], hasMore: false, playerId: null, playerMissing: true };
    conditions.push(aboutPlayer(playerId));
  }
  if (filters.q) {
    const like = `%${filters.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(
      sql`(${auditLog.before}::text ilike ${like} or ${auditLog.after}::text ilike ${like} or ${auditLog.action} ilike ${like})`,
    );
  }

  const raw = await db
    .select({
      id: auditLog.id,
      createdAt: auditLog.createdAt,
      actor: profiles.nickname,
      action: auditLog.action,
      targetType: auditLog.targetType,
      targetId: auditLog.targetId,
      before: auditLog.before,
      after: auditLog.after,
    })
    .from(auditLog)
    .leftJoin(profiles, eq(profiles.id, auditLog.actorId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(LOG_PAGE_SIZE + 1)
    .offset((filters.page - 1) * LOG_PAGE_SIZE);

  const hasMore = raw.length > LOG_PAGE_SIZE;
  const page = raw.slice(0, LOG_PAGE_SIZE);
  const targets = await resolveTargets(db, page);
  const nicknames = await nicknamesIn(db, page);

  return {
    hasMore,
    playerId,
    playerMissing: false,
    rows: page.map((r) => {
      const target = targets.get(`${r.targetType}:${r.targetId}`);
      return {
        id: r.id,
        createdAt: r.createdAt,
        actor: r.actor,
        action: r.action,
        group: groupOf(r.action),
        target: target?.label ?? null,
        role: target?.role ?? null,
        changes: changesOf(r.before, r.after).map((c) => ({
          ...c,
          before: withNames(c.before, nicknames),
          after: withNames(c.after, nicknames),
        })),
      };
    }),
  };
}

// Identyfikatory w szczegółach zamieniamy na nicki i nazwy (czytelniej niż długi kod)
function withNames(value: unknown, names: Map<string, string>): unknown {
  if (typeof value === "string" && names.has(value)) return names.get(value);
  if (Array.isArray(value)) return value.map((v) => withNames(v, names));
  return value;
}

async function nicknamesIn(
  db: Db,
  rows: { before: unknown; after: unknown }[],
): Promise<Map<string, string>> {
  const ids = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string" && UUID.test(v)) ids.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  rows.forEach((r) => {
    walk(r.before);
    walk(r.after);
  });
  if (ids.size === 0) return new Map();
  const list = [...ids];
  const names = new Map<string, string>();
  // Te same identyfikatory mogą wskazywać profil, grę, sklep, ligę, sezon, talię albo dodatek
  const lookups = await Promise.all([
    db
      .select({ id: profiles.id, name: profiles.nickname })
      .from(profiles)
      .where(inArray(profiles.id, list)),
    db.select({ id: games.id, name: games.name }).from(games).where(inArray(games.id, list)),
    db.select({ id: shops.id, name: shops.name }).from(shops).where(inArray(shops.id, list)),
    db
      .select({ id: leagues.id, name: leagues.name })
      .from(leagues)
      .where(inArray(leagues.id, list)),
    db
      .select({ id: seasons.id, name: seasons.name })
      .from(seasons)
      .where(inArray(seasons.id, list)),
    db
      .select({ id: starters.id, name: starters.name })
      .from(starters)
      .where(inArray(starters.id, list)),
    db
      .select({ id: cardSets.id, name: cardSets.code })
      .from(cardSets)
      .where(inArray(cardSets.id, list)),
  ]);
  for (const rows of lookups) for (const r of rows) names.set(r.id, r.name);
  return names;
}

type Target = { label: string; role?: string };

/** Czytelne opisy tego, czego dotyczą wpisy (kilka zapytań na całą stronę). */
async function resolveTargets(
  db: Db,
  rows: { targetType: string; targetId: string | null }[],
): Promise<Map<string, Target>> {
  const byType = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.targetId || !UUID.test(r.targetId)) continue;
    const list = byType.get(r.targetType) ?? [];
    list.push(r.targetId);
    byType.set(r.targetType, list);
  }
  const result = new Map<string, Target>();
  const put = (type: string, id: string, target: Target) => result.set(`${type}:${id}`, target);
  const ids = (type: string) => [...new Set(byType.get(type) ?? [])];

  const entryLabel = (nickname: string, league: string, season: string) =>
    `${nickname} · ${league}: ${season}`;

  if (ids("profile").length) {
    for (const p of await db
      .select({ id: profiles.id, nickname: profiles.nickname })
      .from(profiles)
      .where(inArray(profiles.id, ids("profile")))) {
      put("profile", p.id, { label: p.nickname });
    }
  }
  if (ids("season_entry").length) {
    for (const e of await db
      .select({
        id: seasonEntries.id,
        nickname: profiles.nickname,
        league: leagues.name,
        season: seasons.name,
      })
      .from(seasonEntries)
      .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
      .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
      .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
      .where(inArray(seasonEntries.id, ids("season_entry")))) {
      put("season_entry", e.id, { label: entryLabel(e.nickname, e.league, e.season) });
    }
  }
  if (ids("booster_opening").length) {
    for (const o of await db
      .select({ id: boosterOpenings.id, nickname: profiles.nickname, season: seasons.name })
      .from(boosterOpenings)
      .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
      .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
      .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
      .where(inArray(boosterOpenings.id, ids("booster_opening")))) {
      put("booster_opening", o.id, {
        label: `${o.nickname} · ${o.season} · ${o.id.slice(0, 6).toUpperCase()}`,
      });
    }
  }
  for (const [type, table] of [
    ["booster_grant", boosterGrants],
    ["booster_request", boosterRequests],
  ] as const) {
    if (!ids(type).length) continue;
    for (const g of await db
      .select({ id: table.id, nickname: profiles.nickname, season: seasons.name })
      .from(table)
      .innerJoin(seasonEntries, eq(seasonEntries.id, table.entryId))
      .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
      .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
      .where(inArray(table.id, ids(type)))) {
      put(type, g.id, { label: `${g.nickname} · ${g.season}` });
    }
  }
  if (ids("role_grant").length) {
    for (const g of await db
      .select({
        id: roleGrants.id,
        nickname: profiles.nickname,
        role: roleGrants.role,
        shop: shops.name,
      })
      .from(roleGrants)
      .innerJoin(profiles, eq(profiles.id, roleGrants.profileId))
      .leftJoin(shops, eq(shops.id, roleGrants.shopId))
      .where(inArray(roleGrants.id, ids("role_grant")))) {
      put("role_grant", g.id, {
        label: g.shop ? `${g.nickname} · ${g.shop}` : g.nickname,
        role: g.role,
      });
    }
  }
  if (ids("account_link").length) {
    const links = await db
      .select({ id: accountLinks.id, low: accountLinks.profileLow, high: accountLinks.profileHigh })
      .from(accountLinks)
      .where(inArray(accountLinks.id, ids("account_link")));
    const names = links.length
      ? new Map(
          (
            await db
              .select({ id: profiles.id, nickname: profiles.nickname })
              .from(profiles)
              .where(
                inArray(
                  profiles.id,
                  links.flatMap((l) => [l.low, l.high]),
                ),
              )
          ).map((p) => [p.id, p.nickname]),
        )
      : new Map<string, string>();
    for (const l of links) {
      put("account_link", l.id, { label: `${names.get(l.low)} + ${names.get(l.high)}` });
    }
  }
  for (const [type, table] of [
    ["league", leagues],
    ["shop", shops],
    ["starter", starters],
    ["game", games],
    ["card", cards],
  ] as const) {
    if (!ids(type).length) continue;
    for (const r of await db
      .select({ id: table.id, name: table.name })
      .from(table)
      .where(inArray(table.id, ids(type)))) {
      put(type, r.id, { label: r.name });
    }
  }
  if (ids("season").length) {
    for (const s of await db
      .select({ id: seasons.id, name: seasons.name, league: leagues.name })
      .from(seasons)
      .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
      .where(inArray(seasons.id, ids("season")))) {
      put("season", s.id, { label: `${s.league}: ${s.name}` });
    }
  }
  if (ids("tournament").length) {
    for (const t of await db
      .select({
        id: tournaments.id,
        name: tournaments.name,
        startsAt: tournaments.startsAt,
        season: seasons.name,
      })
      .from(tournaments)
      .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
      .where(inArray(tournaments.id, ids("tournament")))) {
      const day = t.startsAt.toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw" });
      put("tournament", t.id, { label: `${t.season} · ${t.name ?? day}` });
    }
  }
  if (ids("card_rule").length) {
    for (const r of await db
      .select({ id: cardRules.id, target: cardRules.target, field: cardRules.field })
      .from(cardRules)
      .where(inArray(cardRules.id, ids("card_rule")))) {
      put("card_rule", r.id, { label: r.field ? `${r.target} · ${r.field}` : r.target });
    }
  }
  return result;
}

/** Nicki autorów wpisów (podpowiedzi w filtrze „Kto”). */
export async function logActors(db: Db): Promise<string[]> {
  const rows = await db
    .selectDistinct({ nickname: profiles.nickname })
    .from(auditLog)
    .innerJoin(profiles, eq(profiles.id, auditLog.actorId))
    .orderBy(profiles.nickname)
    .limit(500);
  return rows.map((r) => r.nickname);
}

/** Wgląd admina głównego w sprawy konkretnego gracza trafia do logu (12.3). */
export async function logPlayerView(db: Db, actorId: string, playerId: string) {
  await db.insert(auditLog).values({
    actorId,
    action: "logs.view-player",
    targetType: "profile",
    targetId: playerId,
  });
}
