import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { ImportHistory } from "@/components/CardImport/ImportHistory";
import { ImportDetails } from "@/components/CardImport/ImportDetails";
import { ImportFetch } from "@/components/CardImport/ImportFetch";
import { ImportOverview } from "@/components/CardImport/ImportOverview";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { adminToolsAllowed } from "@/server/admin-access";
import { getImport, listImports, type ImportRecord } from "@/server/card-import/service";
import { defaultImagesByName, listSets } from "@/server/cards/queries";
import { defaultPrinting } from "@/server/cards/printings";
import styles from "./page.module.css";

const GAME_SLUG = "eoa";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardImport");
  return { title: t("title") };
}

export default async function CardImportPage({ searchParams }: PageProps<"/admin/cards/import">) {
  const t = await getTranslations("CardImport");
  const nav = await getTranslations("Nav");

  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p className={styles.loading}>{t("loading")}</p>}>
        <ImportScreen searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Część zależna od bazy i adresu, czytana przy każdym wejściu na stronę. */
async function ImportScreen({
  searchParams,
}: Pick<PageProps<"/admin/cards/import">, "searchParams">) {
  await connection();
  const t = await getTranslations("CardImport");

  if (!adminToolsAllowed()) {
    return <p className={styles.notice}>{t("devOnly")}</p>;
  }

  const params = await searchParams;
  const id = typeof params.id === "string" ? params.id : undefined;
  const [record, history] = await Promise.all([
    id ? getImport(getDb(), id) : Promise.resolve(null),
    listImports(getDb(), GAME_SLUG, 10),
  ]);

  const setNames: Record<string, string> = {};
  if (record) {
    for (const set of await listSets(getDb(), GAME_SLUG)) setNames[set.code] = set.name;
    for (const set of record.overview.sets ?? []) setNames[set.code] = set.name;
    for (const set of record.changes.sets.added) setNames[set.code] = set.name;
  }

  return (
    <div className={styles.screen}>
      {id && !record && <p className={styles.notice}>{t("notFound")}</p>}

      <section className={styles.tile} aria-labelledby="import-new">
        <h2 id="import-new">{t("startTitle")}</h2>
        <p className={styles.text}>{t("startText")}</p>
        <ImportFetch />
        {record && <ImportOverview record={record} />}
      </section>

      {record && (
        <ImportDetails
          record={record}
          gameSlug={GAME_SLUG}
          images={await previewImages(record)}
          setNames={setNames}
        />
      )}

      <ImportHistory items={history} currentId={record?.id} />
    </div>
  );
}

/**
 * Grafiki do okna podglądu karty: dla nowych kart z wydań w imporcie,
 * dla pozostałych z bazy.
 */
async function previewImages(record: ImportRecord): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  const newPrintings = Map.groupBy(
    record.changes.printings.added.map((p) => ({ ...p, status: "active", setReleaseDate: null })),
    (p) => p.cardName,
  );
  for (const [name, list] of newPrintings) {
    const image = defaultPrinting(list)?.imageUrl;
    if (image) images[name] = image;
  }
  const others = record.changes.cards.changed.map((c) => c.key).filter((name) => !images[name]);
  for (const [name, image] of await defaultImagesByName(getDb(), GAME_SLUG, others))
    images[name] = image;
  return images;
}
