// Konta powiązane (specyfikacja 12.51, 12.63). Konta dodane do przełącznika na jednym urządzeniu
// należą do jednej osoby, więc „nie zatwierdzasz sam siebie” obejmuje też je.
// Powiązanie jest przechodnie: A–B i B–C oznacza, że A, B i C to jedna osoba.

import { and, asc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import { accountLinks, auditLog, profiles } from "@/db/schema";
import type { Db } from "@/server/card-import/repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Wszystkie profile tej samej osoby (razem z nią): rekurencja po aktywnych powiązaniach.
const linkedSet = (profileId: string) => sql`(
  with recursive person(id) as (
    select ${profileId}::uuid
    union
    select case when l.profile_low = person.id then l.profile_high else l.profile_low end
    from account_links l
    join person on l.profile_low = person.id or l.profile_high = person.id
    where l.revoked_at is null
  )
  select id from person
)`;

/** Warunek do zapytań: wiersz nie należy do tej osoby ani do jej kont powiązanych. */
export function notSamePerson(column: PgColumn | SQL, profileId: string): SQL {
  return sql`${column} not in ${linkedSet(profileId)}`;
}

/** Profil i wszystkie jego konta powiązane. */
export async function samePersonIds(db: Db, profileId: string): Promise<string[]> {
  if (!UUID.test(profileId)) return [profileId];
  const rows = await db.execute<{ id: string }>(sql`select id from ${linkedSet(profileId)} as p`);
  return [...rows].map((r) => r.id);
}

/**
 * Czy osoba decyduje we własnej sprawie: „own” (to samo konto), „linked” (konto powiązane)
 * albo null (ktoś inny).
 */
export async function ownershipConflict(
  db: Db,
  actorId: string,
  ownerId: string,
): Promise<"own" | "linked" | null> {
  if (actorId === ownerId) return "own";
  return (await samePersonIds(db, actorId)).includes(ownerId) ? "linked" : null;
}

const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]) as [string, string];

/**
 * Wiąże nowe konto z kontami już zalogowanymi na urządzeniu. Para odłączona wcześniej przez
 * admina łączy się znowu (to wciąż ta sama osoba na tym samym urządzeniu).
 */
export async function linkProfiles(db: Db, newProfileId: string, deviceProfileIds: string[]) {
  const others = [...new Set(deviceProfileIds)].filter((id) => id !== newProfileId);
  if (others.length === 0) return;
  await db.transaction(async (tx) => {
    for (const other of others) {
      const [low, high] = pair(newProfileId, other);
      const [row] = await tx
        .insert(accountLinks)
        .values({ profileLow: low, profileHigh: high, createdBy: newProfileId })
        .onConflictDoUpdate({
          target: [accountLinks.profileLow, accountLinks.profileHigh],
          set: { revokedAt: null, revokedBy: null, revokeReason: null },
          where: sql`${accountLinks.revokedAt} is not null`,
        })
        .returning({ id: accountLinks.id });
      // Bez zmiany (para już była powiązana) nie ma wpisu w logu
      if (row) {
        await tx.insert(auditLog).values({
          actorId: newProfileId,
          action: "accounts.link",
          targetType: "account_link",
          targetId: row.id,
          after: { profiles: [low, high] },
        });
      }
    }
  });
}

export type LinkedAccount = { linkId: string; profileId: string; nickname: string };

/** Bezpośrednie powiązania profilu (do Konta i Panelu → Gracze). */
export async function directLinks(db: Db, profileId: string): Promise<LinkedAccount[]> {
  if (!UUID.test(profileId)) return [];
  const rows = await db
    .select({
      linkId: accountLinks.id,
      low: accountLinks.profileLow,
      high: accountLinks.profileHigh,
    })
    .from(accountLinks)
    .where(
      and(
        isNull(accountLinks.revokedAt),
        or(eq(accountLinks.profileLow, profileId), eq(accountLinks.profileHigh, profileId)),
      ),
    );
  if (rows.length === 0) return [];
  const otherIds = rows.map((r) => (r.low === profileId ? r.high : r.low));
  const names = await db
    .select({ id: profiles.id, nickname: profiles.nickname })
    .from(profiles)
    .where(inArray(profiles.id, otherIds))
    .orderBy(asc(profiles.nickname));
  return names.map((n) => ({
    profileId: n.id,
    nickname: n.nickname,
    linkId: rows.find((r) => r.low === n.id || r.high === n.id)!.linkId,
  }));
}

/** Bezpośrednie powiązania wielu profili naraz (Panel → Gracze, admin główny). */
export async function linksFor(
  db: Db,
  profileIds: string[],
): Promise<Map<string, LinkedAccount[]>> {
  const ids = profileIds.filter((id) => UUID.test(id));
  const result = new Map<string, LinkedAccount[]>();
  if (ids.length === 0) return result;
  const rows = await db
    .select({
      linkId: accountLinks.id,
      low: accountLinks.profileLow,
      high: accountLinks.profileHigh,
    })
    .from(accountLinks)
    .where(
      and(
        isNull(accountLinks.revokedAt),
        or(inArray(accountLinks.profileLow, ids), inArray(accountLinks.profileHigh, ids)),
      ),
    );
  if (rows.length === 0) return result;
  const all = [...new Set(rows.flatMap((r) => [r.low, r.high]))];
  const names = new Map(
    (
      await db
        .select({ id: profiles.id, nickname: profiles.nickname })
        .from(profiles)
        .where(inArray(profiles.id, all))
    ).map((n) => [n.id, n.nickname]),
  );
  for (const r of rows) {
    for (const [self, other] of [
      [r.low, r.high],
      [r.high, r.low],
    ]) {
      if (!ids.includes(self)) continue;
      const list = result.get(self) ?? [];
      list.push({ linkId: r.linkId, profileId: other, nickname: names.get(other) ?? "?" });
      result.set(self, list);
    }
  }
  return result;
}

export class LinkError extends Error {
  constructor(readonly code: "not-found" | "reason-required" | "own-link") {
    super(code);
  }
}

/** Rozłączenie przez admina głównego, z powodem w logu. Wpis zostaje z datą. */
export async function revokeLink(
  db: Db,
  params: { linkId: string; reason: string; actorId: string },
) {
  const reason = params.reason.trim();
  if (reason.length < 3) throw new LinkError("reason-required");
  if (!UUID.test(params.linkId)) throw new LinkError("not-found");
  // Nikt nie rozłącza własnych kont (inaczej mógłby rozłączyć, zatwierdzić i połączyć znowu)
  const mine = await samePersonIds(db, params.actorId);
  const [link] = await db
    .select({ low: accountLinks.profileLow, high: accountLinks.profileHigh })
    .from(accountLinks)
    .where(eq(accountLinks.id, params.linkId));
  if (!link) throw new LinkError("not-found");
  if (mine.includes(link.low) || mine.includes(link.high)) throw new LinkError("own-link");
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(accountLinks)
      .set({ revokedAt: new Date(), revokedBy: params.actorId, revokeReason: reason.slice(0, 500) })
      .where(and(eq(accountLinks.id, params.linkId), isNull(accountLinks.revokedAt)))
      .returning({ low: accountLinks.profileLow, high: accountLinks.profileHigh });
    if (!row) throw new LinkError("not-found");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "accounts.unlink",
      targetType: "account_link",
      targetId: params.linkId,
      after: { profiles: [row.low, row.high], reason },
    });
  });
}
