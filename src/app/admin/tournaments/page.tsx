import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { warsawToday } from "@/server/auth/permissions";
import { seasonPeriods } from "@/server/boosters/service";
import { listLeagues, listSeasons } from "@/server/seasons/service";
import { listTournaments } from "@/server/tournaments/service";
import { createTournamentAction, deleteTournamentAction, updateTournamentAction } from "./actions";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("TournamentsAdmin");
  return { title: t("title") };
}

export default async function TournamentsAdminPage() {
  const t = await getTranslations("TournamentsAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <TournamentsContent />
      </Suspense>
    </>
  );
}

async function TournamentsContent() {
  const t = await getTranslations("TournamentsAdmin");
  const shops = await allowedShops("tournaments.manage");
  if (shops !== "all" && shops.length === 0) return <NoAccess />;
  const db = getDb();
  const leagues = (await listLeagues(db)).filter(
    (l) => shops === "all" || shops.includes(l.shopId),
  );
  const seasons = (
    await listSeasons(
      db,
      leagues.map((l) => l.id),
    )
  ).filter((s) => s.status !== "finished");
  if (seasons.length === 0) return <p className={styles.muted}>{t("noSeasons")}</p>;
  const tournaments = await listTournaments(
    db,
    seasons.map((s) => s.id),
  );
  const periods = new Map(
    await Promise.all(seasons.map(async (s) => [s.id, await seasonPeriods(db, s.id)] as const)),
  );
  const today = warsawToday();
  const seasonLabel = (seasonId: string) => {
    const season = seasons.find((s) => s.id === seasonId)!;
    const league = leagues.find((l) => l.id === season.leagueId)!;
    return `${league.name}: ${season.name}`;
  };

  const confirmBox = (
    <label className={styles.confirm}>
      <input type="checkbox" name="confirmed" />
      <span>{t("confirm")}</span>
    </label>
  );

  return (
    <div className={styles.screen}>
      <section className={styles.card} aria-labelledby="new-tournament">
        <h2 id="new-tournament" className={styles.heading}>
          {t("newTitle")}
        </h2>
        <AdminForm
          action={createTournamentAction}
          messages="TournamentsAdmin"
          submit={t("create")}
          resetOnDone
        >
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("season")}</span>
              <select name="seasonId" required className={f.input}>
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {seasonLabel(s.id)}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("day")}</span>
              <input type="date" name="day" required defaultValue={today} className={f.input} />
            </label>
            <label className={f.field}>
              <span>{t("time")}</span>
              <input type="time" name="time" required defaultValue="18:00" className={f.input} />
            </label>
            <label className={f.field}>
              <span>{t("name")}</span>
              <input
                name="name"
                maxLength={80}
                className={f.input}
                placeholder={t("namePlaceholder")}
              />
            </label>
          </div>
          <label className={styles.confirm}>
            <input type="checkbox" name="opensBoosterPeriod" defaultChecked />
            <span>{t("opensPeriod")}</span>
          </label>
          {confirmBox}
        </AdminForm>
      </section>

      {seasons.map((season) => {
        const list = tournaments.filter((x) => x.seasonId === season.id);
        const seasonPeriodsList = periods.get(season.id) ?? [];
        return (
          <section key={season.id} className={styles.season} aria-label={seasonLabel(season.id)}>
            <h2 className={styles.heading}>{seasonLabel(season.id)}</h2>
            <p className={styles.muted}>
              {season.boosterMode === "every_weeks"
                ? t("modeWeeks", { qty: season.boosterQty, weeks: season.boosterEveryWeeks })
                : t("modeTournament", { qty: season.boosterQty })}{" "}
              {t("periodsCount", { count: seasonPeriodsList.length })}
            </p>
            {list.length === 0 ? (
              <p className={styles.muted}>{t("none")}</p>
            ) : (
              <ul className={styles.list}>
                {list.map((tour) => (
                  <li
                    key={tour.id}
                    className={`${styles.item} ${tour.day < today ? styles.past : ""}`}
                  >
                    <p className={styles.when}>
                      <strong>
                        {tour.day} {tour.time}
                      </strong>
                      {tour.name && ` · ${tour.name}`}
                      {" · "}
                      {tour.opensBoosterPeriod ? t("opensYes") : t("opensNo")}
                    </p>
                    <details className={styles.details}>
                      <summary className={styles.summary}>{t("edit")}</summary>
                      <AdminForm
                        action={updateTournamentAction}
                        messages="TournamentsAdmin"
                        submit={t("save")}
                        variant="secondary"
                      >
                        <input type="hidden" name="id" value={tour.id} />
                        <div className={f.grid}>
                          <label className={f.field}>
                            <span>{t("day")}</span>
                            <input
                              type="date"
                              name="day"
                              required
                              defaultValue={tour.day}
                              className={f.input}
                            />
                          </label>
                          <label className={f.field}>
                            <span>{t("time")}</span>
                            <input
                              type="time"
                              name="time"
                              required
                              defaultValue={tour.time}
                              className={f.input}
                            />
                          </label>
                          <label className={f.field}>
                            <span>{t("name")}</span>
                            <input
                              name="name"
                              maxLength={80}
                              defaultValue={tour.name ?? ""}
                              className={f.input}
                            />
                          </label>
                        </div>
                        <label className={styles.confirm}>
                          <input
                            type="checkbox"
                            name="opensBoosterPeriod"
                            defaultChecked={tour.opensBoosterPeriod}
                          />
                          <span>{t("opensPeriod")}</span>
                        </label>
                        {confirmBox}
                      </AdminForm>
                      <AdminForm
                        action={deleteTournamentAction}
                        messages="TournamentsAdmin"
                        submit={t("delete")}
                        variant="danger"
                        inline
                      >
                        <input type="hidden" name="id" value={tour.id} />
                        {confirmBox}
                      </AdminForm>
                    </details>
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
