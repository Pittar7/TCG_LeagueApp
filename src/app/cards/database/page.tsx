import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CardFilters } from "@/components/CardFilters/CardFilters";
import { CardGrid } from "@/components/CardGrid/CardGrid";
import { CardTable } from "@/components/CardTable/CardTable";
import { ResultsBar } from "@/components/ResultsBar/ResultsBar";
import { SectionIntro } from "@/components/SectionIntro/SectionIntro";
import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import {
  HIGH_COST,
  SORTS,
  activeFilterCount,
  filterCards,
  filtersToSearch,
  parseFilters,
  sortCards,
} from "@/server/cards/filters";
import { listCardItems, listSets } from "@/server/cards/queries";
import styles from "./page.module.css";

// Na razie jedna gra. Wybór gry dojdzie razem z ligami.
const GAME_SLUG = "eoa";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("database") };
}

export default function CardDatabasePage({ searchParams }: PageProps<"/cards/database">) {
  return (
    <Suspense fallback={<LoadingState />}>
      <CardDatabase searchParams={searchParams} />
    </Suspense>
  );
}

async function LoadingState() {
  const t = await getTranslations("CardDatabase");
  return <p className={styles.muted}>{t("loading")}</p>;
}

async function CardDatabase({ searchParams }: Pick<PageProps<"/cards/database">, "searchParams">) {
  await connection();
  const t = await getTranslations("CardDatabase");
  const g = await getTranslations("Games");
  const pages = await getTranslations("Pages.cards");
  const game = getGame(GAME_SLUG);
  const filters = parseFilters(await searchParams, game);

  const db = getDb();
  const [items, sets] = await Promise.all([listCardItems(db, GAME_SLUG), listSets(db, GAME_SLUG)]);

  if (items.length === 0) {
    return <p className={styles.empty}>{t("noCardsInDatabase")}</p>;
  }

  const intro = pages("intro.database", { sets: sets.map((s) => s.name).join(", ") });

  const cards = sortCards(filterCards(items, filters), filters.sort, game);
  const label = (kind: string, value: string) =>
    g(`${GAME_SLUG}.${kind}.${value}` as "eoa.cardTypes.Unit");
  const subtypes = [...new Set(items.flatMap((c) => c.subtypes))].sort((a, b) =>
    a.localeCompare(b, "en"),
  );

  return (
    <div className={styles.database}>
      <SectionIntro>{intro}</SectionIntro>
      <CardFilters
        values={filters}
        colors={game.colors.map((c) => ({ value: c.value, label: label("colors", c.value) }))}
        types={game.cardTypes.map((v) => ({ value: v, label: label("cardTypes", v) }))}
        rarities={game.rarities.map((v) => ({ value: v, label: label("rarities", v) }))}
        costs={[
          ...Array.from({ length: HIGH_COST }, (_, i) => ({ value: String(i), label: String(i) })),
          { value: `${HIGH_COST}+`, label: `${HIGH_COST}+` },
        ]}
        sets={sets.map((s) => ({ value: s.code, label: `${s.name} (${s.code})` }))}
        subtypes={subtypes}
        sorts={SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) }))}
        activeCount={activeFilterCount(filters)}
      />
      <ResultsBar
        count={cards.length}
        view={filters.view}
        gridHref={`/cards/database${filtersToSearch(filters, { view: "grid" })}`}
        tableHref={`/cards/database${filtersToSearch(filters, { view: "table" })}`}
      />
      {cards.length === 0 ? (
        <p className={styles.empty}>{t("noResults")}</p>
      ) : filters.view === "table" ? (
        <CardTable cards={cards} gameSlug={GAME_SLUG} />
      ) : (
        <CardGrid cards={cards} gameSlug={GAME_SLUG} />
      )}
    </div>
  );
}
