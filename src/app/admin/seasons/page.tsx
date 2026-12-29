import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { SeasonStatusBadge } from "@/components/SeasonStatusBadge/SeasonStatusBadge";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { listLeagues, listSeasons } from "@/server/seasons/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seasons");
  return { title: t("title") };
}

export default async function SeasonsPage() {
  const t = await getTranslations("Seasons");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <SeasonsContent />
      </Suspense>
    </>
  );
}

async function SeasonsContent() {
  const t = await getTranslations("Seasons");
  const format = await getFormatter();
  const shops = await allowedShops("seasons.manage");
  if (shops !== "all" && shops.length === 0) return <NoAccess />;

  const leagues = (await listLeagues(getDb())).filter(
    (l) => shops === "all" || shops.includes(l.shopId),
  );
  const seasons = await listSeasons(
    getDb(),
    leagues.map((l) => l.id),
  );
  const date = (value: string | null) =>
    value ? format.dateTime(new Date(`${value}T12:00:00`), { dateStyle: "medium" }) : "…";

  if (leagues.length === 0) return <p className={styles.muted}>{t("noLeagues")}</p>;

  return (
    <div className={styles.screen}>
      {leagues.map((league) => {
        const list = seasons.filter((s) => s.leagueId === league.id);
        return (
          <section key={league.id} className={styles.league} aria-label={league.name}>
            <div className={styles.head}>
              <h2 className={styles.title}>
                {league.name}
                <span className={styles.muted}>
                  {" · "}
                  {league.shopName} · {league.gameName}
                </span>
              </h2>
              <Link href={`/admin/seasons/new?league=${league.id}`} className={styles.add}>
                {t("add")}
              </Link>
            </div>
            {list.length === 0 ? (
              <p className={styles.muted}>{t("noSeasons")}</p>
            ) : (
              <ul className={styles.list}>
                {list.map((s) => (
                  <li key={s.id} className={styles.item}>
                    <Link href={`/admin/seasons/${s.id}`} className={styles.name}>
                      {s.name}
                    </Link>
                    <SeasonStatusBadge status={s.status} />
                    <span className={styles.muted}>
                      {s.startsOn || s.endsOn
                        ? t("dates", { from: date(s.startsOn), to: date(s.endsOn) })
                        : t("noDates")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
