import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { MarkSeen, PendingEntryActions, StarterActions } from "@/components/Entry/EntryDecision";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { SeasonStatusBadge } from "@/components/SeasonStatusBadge/SeasonStatusBadge";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { boostersToApprove } from "@/server/boosters/service";
import { getCurrentUser } from "@/server/auth/current-user";
import { isNewSpectator, listEntries, type EntryRow } from "@/server/entries/service";
import { listLeagues, listSeasons } from "@/server/seasons/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("EntriesAdmin");
  return { title: t("title") };
}

export default async function EntriesPage() {
  const t = await getTranslations("EntriesAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <EntriesContent />
      </Suspense>
    </>
  );
}

async function EntriesContent() {
  const t = await getTranslations("EntriesAdmin");
  const format = await getFormatter();
  const [shops, approveShops, user] = await Promise.all([
    allowedShops("entries.starter"),
    allowedShops("entries.approve"),
    getCurrentUser(),
  ]);
  if (!user || (shops !== "all" && shops.length === 0)) return <NoAccess />;

  const leagues = (await listLeagues(getDb())).filter(
    (l) => shops === "all" || shops.includes(l.shopId),
  );
  const seasons = (
    await listSeasons(
      getDb(),
      leagues.map((l) => l.id),
    )
  ).filter((s) => s.status === "registration" || s.status === "active");
  const toApprove = await boostersToApprove(
    getDb(),
    user.profileId,
    await allowedShops("boosters.approve"),
  );
  // Boostery ponad limit czekające na admina, nad zgłoszeniami sezonów
  const boosterSection = (
    <section className={styles.group} aria-labelledby="boosters-to-approve">
      <h2 id="boosters-to-approve" className={styles.title}>
        {t("boostersTitle", { count: toApprove.length })}
      </h2>
      {toApprove.length === 0 ? (
        <p className={styles.muted}>{t("none")}</p>
      ) : (
        <ul className={styles.list}>
          {toApprove.map((b) => (
            <li key={b.id} className={styles.item}>
              <Link href={`/cards/boosters/${b.id}`}>
                <strong>{b.ownerNickname}</strong> · {b.setCode} · {b.leagueName}: {b.seasonName}
              </Link>
              <span className={styles.muted}>
                {format.dateTime(b.submittedAt, { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  if (seasons.length === 0) {
    return (
      <div className={styles.screen}>
        {boosterSection}
        <p className={styles.muted}>{t("noOpenSeasons")}</p>
      </div>
    );
  }
  const entries = await listEntries(
    getDb(),
    seasons.map((s) => s.id),
  );
  const date = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className={styles.screen}>
      {boosterSection}
      {seasons.map((season) => {
        const league = leagues.find((l) => l.id === season.leagueId)!;
        const canApprove = approveShops === "all" || approveShops.includes(league.shopId);
        const list = entries.filter((e) => e.seasonId === season.id);
        const pending = list.filter((e) => e.status === "pending");
        const starters = list.filter(
          (e) => e.status === "approved" && e.starterStatus === "pending",
        );
        const spectators = list.filter(isNewSpectator);
        const members = list.filter((e) => e.status === "approved");

        const who = (e: EntryRow) => (
          <span className={styles.who}>
            <strong>{e.nickname}</strong>
            {e.officialId && (
              <span className={styles.muted}>{t("officialId", { id: e.officialId })}</span>
            )}
            {e.profileId === user.profileId && <span className={styles.own}>{t("ownEntry")}</span>}
          </span>
        );

        return (
          <section key={season.id} className={styles.season} aria-label={season.name}>
            <h2 className={styles.title}>
              {league.name} · {season.name} <SeasonStatusBadge status={season.status} />
            </h2>

            <div className={styles.group}>
              <h3 className={styles.groupTitle}>{t("pendingTitle", { count: pending.length })}</h3>
              {pending.length === 0 ? (
                <p className={styles.muted}>{t("none")}</p>
              ) : (
                <ul className={styles.list}>
                  {pending.map((e) => (
                    <li key={e.id} className={styles.item}>
                      {who(e)}
                      <span className={styles.muted}>
                        {e.starterName ? t("starter", { name: e.starterName }) : t("noStarter")}
                        {" · "}
                        {date(e.createdAt)}
                      </span>
                      {season.status === "active" && (
                        <span className={styles.warning}>{t("lateEntry")}</span>
                      )}
                      {e.profileId === user.profileId ? (
                        <p className={styles.muted}>{t("ownEntryText")}</p>
                      ) : (
                        <PendingEntryActions
                          entryId={e.id}
                          hasStarter={e.starterStatus === "pending"}
                          canApprove={canApprove}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={styles.group}>
              <h3 className={styles.groupTitle}>
                {t("startersTitle", { count: starters.length })}
              </h3>
              {starters.length === 0 ? (
                <p className={styles.muted}>{t("none")}</p>
              ) : (
                <ul className={styles.list}>
                  {starters.map((e) => (
                    <li key={e.id} className={styles.item}>
                      {who(e)}
                      <span className={styles.muted}>
                        {t("starter", { name: e.starterName ?? "" })}
                      </span>
                      {e.profileId === user.profileId ? (
                        <p className={styles.muted}>{t("ownEntryText")}</p>
                      ) : (
                        <StarterActions entryId={e.id} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {spectators.length > 0 && (
              <div className={styles.group}>
                <h3 className={styles.groupTitle}>
                  {t("spectatorsTitle", { count: spectators.length })}
                </h3>
                <ul className={styles.list}>
                  {spectators.map((e) => (
                    <li key={e.id} className={styles.item}>
                      {who(e)}
                      <span className={styles.muted}>{date(e.createdAt)}</span>
                    </li>
                  ))}
                </ul>
                <MarkSeen entryIds={spectators.map((e) => e.id)} />
              </div>
            )}

            <details className={styles.members}>
              <summary>{t("membersTitle", { count: members.length })}</summary>
              <ul className={styles.memberList}>
                {members.map((e) => (
                  <li key={e.id}>
                    <strong>{e.nickname}</strong>{" "}
                    <span className={styles.muted}>
                      {t(`levels.${e.level}`)}
                      {e.starterName && e.starterStatus === "approved" && ` · ${e.starterName}`}
                      {e.addedBy && ` · ${t("addedByAdmin")}`}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        );
      })}
    </div>
  );
}
