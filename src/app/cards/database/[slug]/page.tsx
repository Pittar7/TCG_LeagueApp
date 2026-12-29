import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { CardDetail } from "@/components/CardDetail/CardDetail";
import { getDb } from "@/db";
import { getCardBySlug } from "@/server/cards/queries";
import styles from "./page.module.css";

const GAME_SLUG = "eoa";

export async function generateMetadata({
  params,
}: PageProps<"/cards/database/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // Tytuł z adresu, bez zapytania do bazy: "abandon-the-lab" → "Abandon The Lab".
  const title = slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  return { title };
}

export default async function CardPage({ params }: PageProps<"/cards/database/[slug]">) {
  const nav = await getTranslations("CardsNav");
  const t = await getTranslations("CardDatabase");

  return (
    <div className={styles.page}>
      <BackLink href="/cards/database">{nav("database")}</BackLink>
      <Suspense fallback={<p className={styles.muted}>{t("loading")}</p>}>
        <CardContent params={params} />
      </Suspense>
    </div>
  );
}

async function CardContent({ params }: Pick<PageProps<"/cards/database/[slug]">, "params">) {
  await connection();
  const { slug } = await params;
  const card = await getCardBySlug(getDb(), GAME_SLUG, slug);
  if (!card) notFound();
  return <CardDetail card={card} gameSlug={GAME_SLUG} />;
}
