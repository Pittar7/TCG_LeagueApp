import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { MyEntry } from "@/components/Entry/MyEntry";
import { Markdown } from "@/components/Markdown/Markdown";
import { SeasonStatusBadge } from "@/components/SeasonStatusBadge/SeasonStatusBadge";
import { getDb } from "@/db";
import { getLeagueBySlug, leagueOverview } from "@/server/seasons/service";
import { getStarter } from "@/server/starters/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.leagues");
  return { title: t("title") };
}

export default async function LeaguePage({ params }: PageProps<"/leagues/[shop]/[league]">) {
  const t = await getTranslations("Leagues");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/leagues" overHeader>
        {nav("leagues")}
      </BackLink>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <LeagueContent params={params} />
      </Suspense>
    </>
  );
}

async function LeagueContent({ params }: Pick<PageProps<"/leagues/[shop]/[league]">, "params">) {
  await connection();
  const { shop, league: leagueSlug } = await params;
  const t = await getTranslations("Leagues");
  const s = await getTranslations("Seasons");
  const format = await getFormatter();
  const league = await getLeagueBySlug(getDb(), shop, leagueSlug);
  if (!league) notFound();
  const { season, sets, starters } = await leagueOverview(getDb(), league);
  const date = (value: string | null) =>
    value ? format.dateTime(new Date(`${value}T12:00:00`), { dateStyle: "long" }) : "…";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{league.name}</h1>
        <p className={styles.muted}>
          {league.shopName} · {league.gameName}
        </p>
      </header>

      {!season ? (
        <p className={styles.notice}>{t("noSeasonLong")}</p>
      ) : (
        <>
          <section className={styles.card} aria-labelledby="season-title">
            <div className={styles.seasonHead}>
              <h2 id="season-title" className={styles.seasonTitle}>
                {season.name}
              </h2>
              <SeasonStatusBadge status={season.status} />
            </div>
            <dl className={styles.facts}>
              {(season.startsOn || season.endsOn) && (
                <div>
                  <dt>{t("when")}</dt>
                  <dd>{s("dates", { from: date(season.startsOn), to: date(season.endsOn) })}</dd>
                </div>
              )}
              <div>
                <dt>{s("format")}</dt>
                <dd>{s(`formats.${season.format}`)}</dd>
              </div>
              <div>
                <dt>{s("sets")}</dt>
                <dd>
                  {sets.length > 0
                    ? sets.map((x) => `${x.name} (${x.code})`).join(", ")
                    : t("allSets")}
                </dd>
              </div>
              <div>
                <dt>{t("deckRules")}</dt>
                <dd>
                  {season.requireOfficialDeckRules ? t("officialRulesOn") : t("officialRulesOff")}
                </dd>
              </div>
            </dl>
          </section>

          <Suspense>
            <MyEntry
              season={season}
              joinHref={`/leagues/${shop}/${leagueSlug}/join`}
              starters={starters.map((x) => ({ id: x.id, name: x.name }))}
            />
          </Suspense>

          <section className={styles.card} aria-labelledby="starters-title">
            <h2 id="starters-title" className={styles.sectionTitle}>
              {t("starters")}
            </h2>
            <p className={styles.muted}>{s(`policies.${season.starterPolicy}`)}</p>
            {starters.length === 0 ? (
              <p>{t("noStarters")}</p>
            ) : (
              <StarterList ids={starters.map((x) => x.id)} />
            )}
          </section>

          <section className={styles.card} aria-labelledby="rules-title">
            <h2 id="rules-title" className={styles.sectionTitle}>
              {s("rules")}
            </h2>
            {season.rulesMd.trim() ? (
              <Markdown>{season.rulesMd}</Markdown>
            ) : (
              <p className={styles.muted}>{t("noRules")}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/** Talie startowe z rozwijanym składem. */
async function StarterList({ ids }: { ids: string[] }) {
  const t = await getTranslations("Leagues");
  const kinds = await getTranslations("Seasons.kinds");
  const list = (await Promise.all(ids.map((id) => getStarter(getDb(), id)))).filter(
    (x) => x !== null,
  );
  return (
    <ul className={styles.starters}>
      {list.map((starter) => (
        <li key={starter.id}>
          <details className={styles.starter}>
            <summary>
              <span className={styles.starterName}>{starter.name}</span>
              <span className={styles.muted}>
                {kinds(starter.kind)} · {t("cardsTotal", { count: starter.total })}
                {starter.description && ` · ${starter.description}`}
              </span>
            </summary>
            <ul className={styles.cardList}>
              {starter.cards.map((c) => (
                <li key={c.cardId}>
                  {c.count} × {c.name}
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}
