import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { ImportHistory } from "@/components/CardImport/ImportHistory";
import { ImportPreview } from "@/components/CardImport/ImportPreview";
import { ImportStart } from "@/components/CardImport/ImportStart";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { adminToolsAllowed } from "@/server/admin-access";
import { getImport, listImports } from "@/server/card-import/service";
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
      <BackLink href="/admin">{nav("admin")}</BackLink>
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

  return (
    <div className={styles.screen}>
      {id && !record && <p className={styles.notice}>{t("notFound")}</p>}
      {record ? <ImportPreview record={record} /> : <ImportStart />}
      {record && record.status !== "preview" && <ImportStart />}
      <ImportHistory items={history} currentId={record?.id} />
    </div>
  );
}
