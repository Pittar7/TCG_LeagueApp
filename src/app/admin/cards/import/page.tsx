import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { ImportHistory } from "@/components/CardImport/ImportHistory";
import { ImportDetails } from "@/components/CardImport/ImportDetails";
import { ImportFetch } from "@/components/CardImport/ImportFetch";
import { ImportOverview } from "@/components/CardImport/ImportOverview";
import { SkipSetsForm } from "@/components/CardImport/SkipSetsForm";
import { listActiveRules } from "@/server/card-rules/service";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { isAllowed } from "@/server/admin-access";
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

  if (!(await isAllowed("cards.manage"))) return <NoAccess />;

  const params = await searchParams;
  const id = typeof params.id === "string" ? params.id : undefined;
  const [record, history] = await Promise.all([
    id ? getImport(getDb(), id) : Promise.resolve(null),
    listImports(getDb(), GAME_SLUG, 10),
  ]);

  const [dbSets, rules] = await Promise.all([
    listSets(getDb(), GAME_SLUG),
    listActiveRules(getDb(), GAME_SLUG),
  ]);
  const skipped = new Set(rules.filter((r) => r.kind === "skip_set").map((r) => r.target));

  const setNames: Record<string, string> = {};
  for (const set of dbSets) setNames[set.code] = set.name;
  for (const set of record?.overview.skipped?.sets ?? []) setNames[set.code] = set.name;
  if (record) {
    for (const set of record.overview.sets ?? []) setNames[set.code] = set.name;
    for (const set of record.changes.sets.added) setNames[set.code] = set.name;
  }
  // Dodatki do wyboru: znane z bazy i z importu oraz pomijane (te mogą nie być w bazie).
  const setOptions = [...new Set([...Object.keys(setNames), ...skipped])].map((code) => ({
    code,
    name: setNames[code] ?? code,
    skipped: skipped.has(code),
  }));

  // Poprawki admina: przy zmienionych polach podgląd pokazuje, że obowiązuje poprawka.
  const corrections: Record<string, string[]> = {};
  for (const rule of rules) {
    if (rule.kind === "card_field" && rule.field)
      (corrections[rule.target] ??= []).push(rule.field);
  }

  return (
    <div className={styles.screen}>
      {id && !record && <p className={styles.notice}>{t("notFound")}</p>}

      <section className={styles.tile} aria-labelledby="import-new">
        <h2 id="import-new">{t("startTitle")}</h2>
        <p className={styles.text}>{t("startText")}</p>
        <ImportFetch />
        <SkipSetsForm sets={setOptions} />
        {record && <ImportOverview record={record} />}
      </section>

      {record && (
        <ImportDetails
          record={record}
          gameSlug={GAME_SLUG}
          images={await previewImages(record)}
          setNames={setNames}
          corrections={corrections}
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
