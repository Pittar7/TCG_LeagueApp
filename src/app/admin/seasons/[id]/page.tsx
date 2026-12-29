import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { SeasonFormLoader } from "@/components/SeasonForm/SeasonFormLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seasons");
  return { title: t("editTitle") };
}

export default async function SeasonPage({
  params,
  searchParams,
}: PageProps<"/admin/seasons/[id]">) {
  const t = await getTranslations("Seasons");
  return (
    <>
      <BackLink href="/admin/seasons" overHeader>
        {t("title")}
      </BackLink>
      <PageHeader title={t("editTitle")} lead={t("formLead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <SeasonFormLoader
          mode="edit"
          id={params.then((p) => p.id)}
          saved={searchParams.then((p) => p.saved === "1")}
        />
      </Suspense>
    </>
  );
}
