import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { CardDetailLoader } from "@/components/CardDetail/CardDetailLoader";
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
        <CardDetailLoader gameSlug={GAME_SLUG} slug={params.then((p) => p.slug)} />
      </Suspense>
    </div>
  );
}
