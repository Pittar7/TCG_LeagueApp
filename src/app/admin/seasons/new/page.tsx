import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { SeasonFormLoader } from "@/components/SeasonForm/SeasonFormLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seasons");
  return { title: t("newTitle") };
}

export default async function NewSeasonPage({ searchParams }: PageProps<"/admin/seasons/new">) {
  const t = await getTranslations("Seasons");
  return (
    <>
      <BackLink href="/admin/seasons" overHeader>
        {t("title")}
      </BackLink>
      <PageHeader title={t("newTitle")} lead={t("formLead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <SeasonFormLoader
          mode="new"
          leagueId={searchParams.then((p) => (typeof p.league === "string" ? p.league : ""))}
        />
      </Suspense>
    </>
  );
}
