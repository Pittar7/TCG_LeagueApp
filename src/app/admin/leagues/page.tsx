import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { listGames, listLeaguesAdmin, listShopsAdmin } from "@/server/structure/service";
import {
  archiveLeagueAction,
  createLeagueAction,
  deleteLeagueAction,
  renameLeagueAction,
} from "./actions";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("LeaguesAdmin");
  return { title: t("title") };
}

export default async function LeaguesAdminPage() {
  const t = await getTranslations("LeaguesAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <LeaguesContent />
      </Suspense>
    </>
  );
}

async function LeaguesContent() {
  const t = await getTranslations("LeaguesAdmin");
  const shops = await allowedShops("leagues.manage");
  if (shops !== "all" && shops.length === 0) return <NoAccess />;
  const db = getDb();
  const [allShops, games, leagues] = await Promise.all([
    listShopsAdmin(db),
    listGames(db),
    listLeaguesAdmin(db),
  ]);
  const myShops = allShops.filter((s) => shops === "all" || shops.includes(s.id));
  const myLeagues = leagues.filter((l) => shops === "all" || shops.includes(l.shopId));

  return (
    <div className={styles.screen}>
      <section className={styles.card} aria-labelledby="new-league">
        <h2 id="new-league" className={styles.title}>
          {t("newTitle")}
        </h2>
        <AdminForm
          action={createLeagueAction}
          messages="LeaguesAdmin"
          submit={t("create")}
          resetOnDone
        >
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("shop")}</span>
              <select name="shopId" required className={f.input}>
                {myShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("game")}</span>
              <select name="gameId" required className={f.input}>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("name")}</span>
              <input
                name="name"
                required
                minLength={2}
                maxLength={80}
                className={f.input}
                placeholder={t("namePlaceholder")}
              />
            </label>
            <label className={f.field}>
              <span>{t("slug")}</span>
              <input
                name="slug"
                maxLength={50}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                className={f.input}
                placeholder={t("slugPlaceholder")}
              />
              <span className={f.hint}>{t("slugHint")}</span>
            </label>
          </div>
        </AdminForm>
      </section>

      {myLeagues.length === 0 ? (
        <p className={styles.muted}>{t("none")}</p>
      ) : (
        <ul className={styles.list}>
          {myLeagues.map((league) => (
            <li
              key={league.id}
              className={`${styles.item} ${league.archivedAt ? styles.archived : ""}`}
            >
              <div className={styles.head}>
                <Link href={`/leagues/${league.shopSlug}/${league.slug}`} className={styles.name}>
                  {league.name}
                </Link>
                <span className={styles.muted}>
                  {league.shopName} · {league.gameName} · /leagues/{league.shopSlug}/{league.slug} ·{" "}
                  {t("seasons", { count: league.seasons })}
                  {league.archivedAt && ` · ${t("archived")}`}
                </span>
              </div>
              <AdminForm
                action={renameLeagueAction}
                messages="LeaguesAdmin"
                submit={t("rename")}
                variant="secondary"
                inline
              >
                <input type="hidden" name="id" value={league.id} />
                <label className={f.field}>
                  <span className="sr-only">{t("name")}</span>
                  <input
                    name="name"
                    defaultValue={league.name}
                    required
                    minLength={2}
                    maxLength={80}
                    className={f.input}
                  />
                </label>
              </AdminForm>
              <div className={styles.actions}>
                <AdminForm
                  action={archiveLeagueAction}
                  messages="LeaguesAdmin"
                  submit={league.archivedAt ? t("restore") : t("archive")}
                  variant="secondary"
                  inline
                >
                  <input type="hidden" name="id" value={league.id} />
                  <input
                    type="hidden"
                    name="archived"
                    value={league.archivedAt ? "false" : "true"}
                  />
                </AdminForm>
                {league.seasons === 0 && (
                  <AdminForm
                    action={deleteLeagueAction}
                    messages="LeaguesAdmin"
                    submit={t("delete")}
                    variant="danger"
                    inline
                  >
                    <input type="hidden" name="id" value={league.id} />
                  </AdminForm>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
