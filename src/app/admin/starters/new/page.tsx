import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StarterEditorLoader } from "@/components/StarterEditor/StarterEditorLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Starters");
  return { title: t("newTitle") };
}

export default async function NewStarterPage({ searchParams }: PageProps<"/admin/starters/new">) {
  const t = await getTranslations("Starters");
  return (
    <>
      <BackLink href="/admin/starters" overHeader>
        {t("title")}
      </BackLink>
      <PageHeader title={t("newTitle")} lead={t("editorLead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <NewStarter searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NewStarter({
  searchParams,
}: Pick<PageProps<"/admin/starters/new">, "searchParams">) {
  const { kind } = await searchParams;
  return <StarterEditorLoader mode="new" kind={kind === "official" ? "official" : "custom"} />;
}
