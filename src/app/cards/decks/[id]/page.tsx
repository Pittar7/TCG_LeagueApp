import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { DeckEditorLoader } from "@/components/DeckEditor/DeckEditorLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Decks");
  return { title: t("editTitle") };
}

export default async function DeckPage({ params, searchParams }: PageProps<"/cards/decks/[id]">) {
  const t = await getTranslations("Decks");
  const nav = await getTranslations("CardsNav");
  return (
    <>
      <BackLink href="/cards/decks">{nav("decks")}</BackLink>
      <h2>{t("editTitle")}</h2>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <DeckEditorLoader
          mode="edit"
          id={params.then((p) => p.id)}
          saved={searchParams.then((p) => p.saved === "1")}
        />
      </Suspense>
    </>
  );
}
