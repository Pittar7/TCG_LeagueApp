import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CardFilters } from "@/components/CardFilters/CardFilters";
import { CardGrid } from "@/components/CardGrid/CardGrid";
import { CountBadge } from "@/components/Collection/CountBadge";
import { MyColorsForm } from "@/components/Collection/MyColorsForm";
import { DeckPicker } from "@/components/Collection/DeckPicker";
import { ProgressPanel } from "@/components/Collection/ProgressPanel";
import { SectionIntro } from "@/components/SectionIntro/SectionIntro";
import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { listCardItems } from "@/server/cards/queries";
import { compareDeck } from "@/server/decks/compare";
import { getDeck, listDecks } from "@/server/decks/service";
import {
  HIGH_COST,
  SORTS,
  activeFilterCount,
  filterCards,
  parseFilters,
  sortCards,
} from "@/server/cards/filters";
import {
  OWN_FILTERS,
  computeProgress,
  matchesOwn,
  type OwnFilter,
} from "@/server/collection/progress";
import {
  effectiveMyColors,
  entriesWithoutCollection,
  myCollectionEntries,
  COLLECTION_SOURCE_FILTERS,
  ownedCounts,
  type CollectionSourceFilter,
  seasonCards,
} from "@/server/collection/service";
import sectionStyles from "../section.module.css";
import styles from "./page.module.css";

// Kolejność w filtrze posiadania: domyślne „Posiadane” na górze, „Wszystkie” na końcu.
const OWN_ORDER: OwnFilter[] = ["owned", "full", "partial", "missing", "all"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("collection") };
}

export default async function CollectionPage({ searchParams }: PageProps<"/cards/collection">) {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");
  const c = await getTranslations("Collection");
  return (
    <section aria-label={nav("collection")} className={sectionStyles.section}>
      <SectionIntro>{t("intro.collection")}</SectionIntro>
      <Suspense fallback={<p className={styles.muted}>{c("loading")}</p>}>
        <Collection searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Collection({ searchParams }: Pick<PageProps<"/cards/collection">, "searchParams">) {
  await connection();
  const t = await getTranslations("Collection");
  const db = getDb();
  const user = await getCurrentUser();
  if (!user) {
    return (
      <p className={styles.notice}>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>
    );
  }

  const entries = await myCollectionEntries(db, user.profileId);
  if (entries.length === 0) {
    const other = await entriesWithoutCollection(db, user.profileId);
    const message = other.some((e) => e.level === "candidate")
      ? t("noCollectionCandidate")
      : other.some((e) => e.level === "spectator")
        ? t("noCollectionSpectator")
        : t("noCollection");
    return (
      <div className={styles.notice}>
        <p>{message}</p>
        <Link href="/leagues">{t("toLeagues")}</Link>
      </div>
    );
  }

  const params = await searchParams;
  const entryParam = typeof params.entry === "string" ? params.entry : undefined;
  const entry = entries.find((e) => e.entryId === entryParam) ?? entries[0];
  const game = getGame(entry.gameSlug);
  const g = await getTranslations("Games");
  const label = (kind: string, value: string) =>
    g(`${entry.gameSlug}.${kind}.${value}` as "eoa.cardTypes.Unit");

  // Źródło kart (12.69): licznik i lista mogą pokazywać tylko karty ze startera albo z boosterów.
  // Postęp kolekcji zawsze liczymy z całości.
  const source = (COLLECTION_SOURCE_FILTERS as readonly string[]).includes(String(params.src))
    ? (params.src as CollectionSourceFilter)
    : "all";
  const [{ items, setCodes, setNames }, owned, fromSource, myColors, decks] = await Promise.all([
    seasonCards(db, entry),
    ownedCounts(db, entry.entryId),
    source === "all" ? null : ownedCounts(db, entry.entryId, source),
    effectiveMyColors(db, entry),
    listDecks(db, user.profileId, entry.gameSlug),
  ]);
  const deckParam = typeof params.deck === "string" ? params.deck : null;
  const deck = deckParam ? await getDeck(db, deckParam, user.profileId) : null;
  const countOf = (name: string) => owned.get(name) ?? 0;
  const shownOf = (name: string) => (fromSource ?? owned).get(name) ?? 0;
  const playset = game.playsetSize;

  const progress = computeProgress(
    items.map((i) => ({ ...i, count: countOf(i.name) })),
    playset,
    { myColors, setOrder: setCodes, rarityOrder: game.rarities },
  );

  const filters = parseFilters(params, game);
  // Domyślnie tylko posiadane karty. „Wszystkie” trzeba wybrać (own=all).
  const own = (OWN_FILTERS as readonly string[]).includes(String(params.own))
    ? (params.own as OwnFilter)
    : "owned";
  const visible = sortCards(
    filterCards(items, filters).filter((c) => matchesOwn(shownOf(c.name), own, playset)),
    filters.sort,
    game,
  );
  const subtypes = [...new Set(items.flatMap((c) => c.subtypes))].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  const keep: Record<string, string> = { entry: entry.entryId };
  const exportHref = (format: string) =>
    `/cards/collection/export?entry=${entry.entryId}&format=${format}`;

  return (
    <div className={styles.collection}>
      {entries.length > 1 && (
        <nav aria-label={t("seasons")} className={styles.seasons}>
          {entries.map((e) => (
            <Link
              key={e.entryId}
              href={`/cards/collection?entry=${e.entryId}`}
              aria-current={e.entryId === entry.entryId ? "page" : undefined}
              className={styles.seasonLink}
            >
              {e.leagueName} · {e.seasonName}
            </Link>
          ))}
        </nav>
      )}
      <p className={styles.where}>
        {t("where", { league: entry.leagueName, shop: entry.shopName, season: entry.seasonName })}
        {entry.seasonStatus === "finished" && ` · ${t("finished")}`}
      </p>

      <ProgressPanel
        progress={progress}
        playset={playset}
        setNames={setNames}
        rarityLabel={(r) => label("rarities", r)}
        colorsLabel={myColors.map((c) => label("colors", c)).join(", ")}
      >
        <MyColorsForm
          key={myColors.join(",")}
          entryId={entry.entryId}
          options={game.colors
            .filter((c) => c.countsTowardLimit)
            .map((c) => ({ value: c.value, label: label("colors", c.value) }))}
          selected={myColors}
          isDefault={entry.myColors === null}
        />
      </ProgressPanel>

      {decks.length > 0 ? (
        <DeckPicker
          decks={decks.map((d) => ({ id: d.id, name: d.name }))}
          current={deck?.id ?? null}
          entryId={entry.entryId}
        />
      ) : (
        <p className={styles.muted}>
          {t("noDecks")} <Link href="/cards/decks/new">{t("createDeck")}</Link>
        </p>
      )}

      {deck ? (
        <DeckComparison deck={deck} owned={owned} gameSlug={entry.gameSlug} />
      ) : (
        <>
          <div className={styles.export}>
            <span>{t("export")}</span>
            <a href={exportHref("txt")} download>
              {t("exportTxt")}
            </a>
            <a href={exportHref("csv")} download>
              {t("exportCsv")}
            </a>
          </div>

          <CardFilters
            values={filters}
            colors={game.colors.map((c) => ({ value: c.value, label: label("colors", c.value) }))}
            types={game.cardTypes.map((v) => ({ value: v, label: label("cardTypes", v) }))}
            rarities={game.rarities.map((v) => ({ value: v, label: label("rarities", v) }))}
            costs={[
              ...Array.from({ length: HIGH_COST }, (_, i) => ({
                value: String(i),
                label: String(i),
              })),
              { value: `${HIGH_COST}+`, label: `${HIGH_COST}+` },
            ]}
            sets={setCodes.map((code) => ({
              value: code,
              label: `${setNames.get(code)} (${code})`,
            }))}
            subtypes={subtypes}
            sorts={SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) }))}
            activeCount={
              activeFilterCount(filters) + (own === "owned" ? 0 : 1) + (source === "all" ? 0 : 1)
            }
            keep={keep}
            extra={
              <>
                <label className={styles.ownField}>
                  <span className="sr-only">{t("own")}</span>
                  <select
                    name="own"
                    defaultValue={own === "owned" ? "" : own}
                    className={styles.select}
                  >
                    {OWN_ORDER.map((o) => (
                      <option key={o} value={o === "owned" ? "" : o}>
                        {t(`owns.${o}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.ownField}>
                  <span className="sr-only">{t("source")}</span>
                  <select
                    name="src"
                    defaultValue={source === "all" ? "" : source}
                    className={styles.select}
                  >
                    {COLLECTION_SOURCE_FILTERS.map((o) => (
                      <option key={o} value={o === "all" ? "" : o}>
                        {t(`sources.${o}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            }
          />

          <p className={styles.muted} aria-live="polite">
            {t("count", { count: visible.length })}
          </p>
          {visible.length === 0 ? (
            <p className={styles.muted}>{t("noResults")}</p>
          ) : (
            <CardGrid
              cards={visible}
              gameSlug={entry.gameSlug}
              badge={(c) => <CountBadge count={shownOf(c.name)} playset={playset} />}
              dimmed={(c) => shownOf(c.name) === 0}
            />
          )}
        </>
      )}
    </div>
  );
}

/** Porównanie zapisanej talii z kolekcją: „mam / w talii”, sideboard liczony razem. */
async function DeckComparison({
  deck,
  owned,
  gameSlug,
}: {
  deck: NonNullable<Awaited<ReturnType<typeof getDeck>>>;
  owned: Map<string, number>;
  gameSlug: string;
}) {
  const t = await getTranslations("Collection");
  const comparison = compareDeck(deck.lines, owned);
  const rowByName = new Map(comparison.rows.map((r) => [r.name, r]));
  const cards = (await listCardItems(getDb(), gameSlug))
    .filter((c) => rowByName.has(c.name))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  return (
    <section className={styles.compare} aria-labelledby="compare-title">
      <h2 id="compare-title" className={styles.compareTitle}>
        {t("compareTitle", { name: deck.name })}
      </h2>
      {comparison.missingTotal === 0 ? (
        <p className={styles.ok}>{t("deckComplete")}</p>
      ) : (
        <div className={styles.missingBox}>
          <p className={styles.missingTitle}>
            {t("deckMissing", { count: comparison.missingTotal })}
          </p>
          <ul className={styles.missingList}>
            {comparison.missingRows.map((r) => (
              <li key={r.name}>
                {t("missingRow", {
                  name: r.name,
                  owned: r.owned,
                  needed: r.needed,
                  missing: r.missing,
                })}
                {r.inSideboard && " (SB)"}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={styles.muted}>{t("sideboardNote")}</p>
      <CardGrid
        cards={cards}
        gameSlug={gameSlug}
        badge={(c) => {
          const row = rowByName.get(c.name)!;
          return (
            <CountBadge count={row.owned} playset={row.needed} sideboard={row.inSideboard} deck />
          );
        }}
        dimmed={(c) => (owned.get(c.name) ?? 0) === 0}
      />
      <Link href="/cards/collection" className={styles.endCompare}>
        {t("endCompare")}
      </Link>
    </section>
  );
}
