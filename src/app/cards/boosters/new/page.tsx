import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { BoosterEditorLoader } from "@/components/Booster/BoosterEditorLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Boosters");
  return { title: t("newTitle") };
}

export default async function NewBoosterPage() {
  const t = await getTranslations("Boosters");
  return (
    <>
      <BackLink href="/cards/boosters">{t("back")}</BackLink>
      <h1>{t("newTitle")}</h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <BoosterEditorLoader mode="new" />
      </Suspense>
    </>
  );
}
