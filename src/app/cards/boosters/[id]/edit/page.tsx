import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { BoosterEditorLoader } from "@/components/Booster/BoosterEditorLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Boosters");
  return { title: t("editTitle") };
}

export default async function EditBoosterPage({ params }: PageProps<"/cards/boosters/[id]/edit">) {
  const t = await getTranslations("Boosters");
  const id = params.then((p) => p.id);
  return (
    <>
      <BackLink href="/cards/boosters">{t("back")}</BackLink>
      <h1>{t("editTitle")}</h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <BoosterEditorLoader mode="edit" id={id} />
      </Suspense>
    </>
  );
}
