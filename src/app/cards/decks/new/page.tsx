import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { DeckEditorLoader } from "@/components/DeckEditor/DeckEditorLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Decks");
  return { title: t("newTitle") };
}

export default async function NewDeckPage() {
  const t = await getTranslations("Decks");
  const nav = await getTranslations("CardsNav");
  return (
    <>
      <BackLink href="/cards/decks">{nav("decks")}</BackLink>
      <h2>{t("newTitle")}</h2>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <DeckEditorLoader mode="new" />
      </Suspense>
    </>
  );
}
