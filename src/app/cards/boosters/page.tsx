import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SectionIntro } from "@/components/SectionIntro/SectionIntro";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import {
  boosterSeasons,
  boostersToWitness,
  myBoosters,
  type BoosterListItem,
} from "@/server/boosters/service";
import sectionStyles from "../section.module.css";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("boosters") };
}

export default async function BoostersPage() {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");
  const b = await getTranslations("Boosters");
  return (
    <section aria-label={nav("boosters")} className={sectionStyles.section}>
      <SectionIntro>{t("intro.boosters")}</SectionIntro>
      <Suspense fallback={<p>{b("loading")}</p>}>
        <BoosterLists />
      </Suspense>
    </section>
  );
}

async function BoosterLists() {
  await connection();
  const t = await getTranslations("Boosters");
  const user = await getCurrentUser();
  if (!user) return <p>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>;
  const db = getDb();
  const [seasons, mine, adminShops] = await Promise.all([
    boosterSeasons(db, user.profileId),
    myBoosters(db, user.profileId),
    allowedShops("boosters.witness"),
  ]);
  const toWitness = await boostersToWitness(db, user.profileId, adminShops);

  return (
    <div className={styles.lists}>
      {seasons.length > 0 ? (
        <Link href="/cards/boosters/new" className={styles.addLink}>
          {t("add")}
        </Link>
      ) : (
        <p className={styles.muted}>{t("noSeason")}</p>
      )}

      {(toWitness.length > 0 ||
        adminShops === "all" ||
        adminShops.length > 0 ||
        seasons.length > 0) && (
        <section aria-labelledby="to-witness" className={styles.section}>
          <h2 id="to-witness" className={styles.heading}>
            {t("toWitnessTitle", { count: toWitness.length })}
          </h2>
          {toWitness.length === 0 ? (
            <p className={styles.muted}>{t("toWitnessEmpty")}</p>
          ) : (
            <BoosterList items={toWitness} showOwner />
          )}
        </section>
      )}

      <section aria-labelledby="mine" className={styles.section}>
        <h2 id="mine" className={styles.heading}>
          {t("mineTitle")}
        </h2>
        {mine.length === 0 ? (
          <p className={styles.muted}>{t("mineEmpty")}</p>
        ) : (
          <BoosterList items={mine} />
        )}
      </section>
    </div>
  );
}

async function BoosterList({
  items,
  showOwner = false,
}: {
  items: BoosterListItem[];
  showOwner?: boolean;
}) {
  const t = await getTranslations("Boosters");
  const format = await getFormatter();
  return (
    <ul className={styles.list}>
      {items.map((b) => (
        <li key={b.id}>
          <Link href={`/cards/boosters/${b.id}`} className={styles.item}>
            <span className={styles.itemMain}>
              <strong>
                {showOwner
                  ? b.ownerNickname
                  : `${b.setCode} · ${t("packs", { count: b.packCount })}`}
              </strong>
              <span className={`${styles.status} ${styles[`status-${b.status}`]}`}>
                {t(`statuses.${b.status}`)}
              </span>
            </span>
            <span className={styles.muted}>
              {showOwner && `${b.setCode} · ${t("packs", { count: b.packCount })} · `}
              {t("cardsCount", { count: b.totalCards })} · {b.leagueName}: {b.seasonName} ·{" "}
              {format.dateTime(b.submittedAt, { dateStyle: "short", timeStyle: "short" })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
