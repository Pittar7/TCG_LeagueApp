import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StarterEditorLoader } from "@/components/StarterEditor/StarterEditorLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Starters");
  return { title: t("editTitle") };
}

export default async function StarterPage({
  params,
  searchParams,
}: PageProps<"/admin/starters/[id]">) {
  const t = await getTranslations("Starters");
  return (
    <>
      <BackLink href="/admin/starters" overHeader>
        {t("title")}
      </BackLink>
      <PageHeader title={t("editTitle")} lead={t("editorLead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <StarterEditorLoader
          mode="edit"
          id={params.then((p) => p.id)}
          saved={searchParams.then((p) => p.saved === "1")}
        />
      </Suspense>
    </>
  );
}
