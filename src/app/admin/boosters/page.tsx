import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { adminAddedBoosters } from "@/server/boosters/service";
import { shopSeasons } from "@/server/players/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AdminBoosters");
  return { title: t("title") };
}

export default async function AdminBoostersPage({ searchParams }: PageProps<"/admin/boosters">) {
  const t = await getTranslations("AdminBoosters");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <AdminBoostersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function AdminBoostersContent({
  searchParams,
}: Pick<PageProps<"/admin/boosters">, "searchParams">) {
  const t = await getTranslations("AdminBoosters");
  const b = await getTranslations("Boosters");
  const format = await getFormatter();
  // Listę widzi każdy, kto może wpisywać (admin główny, organizator)
  const shops = await allowedShops("boosters.enter");
  if (shops !== "all" && shops.length === 0) return <NoAccess />;
  const params = await searchParams;
  const query = (one(params.q) ?? "").slice(0, 60);
  const db = getDb();
  const seasons = await shopSeasons(db, shops);
  const seasonParam = one(params.season) ?? "";
  const seasonId = seasons.some((s) => s.id === seasonParam) ? seasonParam : null;
  const items = await adminAddedBoosters(db, shops, { query, seasonId });

  return (
    <div className={styles.screen}>
      <p className={styles.muted}>{t("howToAdd")}</p>
      <form method="get" action="/admin/boosters" className={styles.filters}>
        <label className={f.field}>
          <span>{t("search")}</span>
          <input type="search" name="q" defaultValue={query} className={f.input} />
        </label>
        <label className={f.field}>
          <span>{t("season")}</span>
          <select name="season" defaultValue={seasonId ?? ""} className={f.input}>
            <option value="">{t("allSeasons")}</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.leagueName}: {s.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={styles.filterButton}>
          {t("filter")}
        </button>
      </form>
      {items.length === 0 ? (
        <p className={styles.muted}>{t("none")}</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/cards/boosters/${item.id}`} className={styles.item}>
                <span className={styles.main}>
                  <strong>{item.ownerNickname}</strong>
                  <span>
                    {item.setCode} · {b("packs", { count: item.packCount })} ·{" "}
                    {b("cardsCount", { count: item.totalCards })}
                  </span>
                </span>
                <span className={styles.muted}>
                  {t("meta", {
                    opened: item.openedOn,
                    by: item.addedByNickname,
                    added: format.dateTime(item.submittedAt, {
                      dateStyle: "short",
                      timeStyle: "short",
                    }),
                    season: `${item.leagueName}: ${item.seasonName}`,
                  })}
                </span>
                {item.adminNote && <span>„{item.adminNote}”</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
