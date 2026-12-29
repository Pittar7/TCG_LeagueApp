import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { SeasonStatusBadge } from "@/components/SeasonStatusBadge/SeasonStatusBadge";
import { getDb } from "@/db";
import { currentSeason } from "@/server/seasons/rules";
import { listLeagues, listSeasons } from "@/server/seasons/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.leagues");
  return { title: t("title") };
}

export default async function LeaguesPage() {
  const t = await getTranslations("Pages.leagues");
  const l = await getTranslations("Leagues");
  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{l("loading")}</p>}>
        <LeagueList />
      </Suspense>
    </>
  );
}

async function LeagueList() {
  await connection();
  const t = await getTranslations("Leagues");
  const leagues = await listLeagues(getDb());
  const seasons = await listSeasons(
    getDb(),
    leagues.map((l) => l.id),
  );
  if (leagues.length === 0) return <p className={styles.muted}>{t("none")}</p>;

  return (
    <ul className={styles.list}>
      {leagues.map((league) => {
        const season = currentSeason(seasons.filter((s) => s.leagueId === league.id));
        return (
          <li key={league.id}>
            <Link href={`/leagues/${league.shopSlug}/${league.slug}`} className={styles.tile}>
              <span className={styles.name}>{league.name}</span>
              <span className={styles.muted}>
                {league.shopName} · {league.gameName}
              </span>
              {season ? (
                <span className={styles.season}>
                  {season.name} <SeasonStatusBadge status={season.status} />
                </span>
              ) : (
                <span className={styles.muted}>{t("noSeason")}</span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
