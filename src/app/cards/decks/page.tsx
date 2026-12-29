import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/ComingSoon/ComingSoon";
import { SectionIntro } from "@/components/SectionIntro/SectionIntro";
import styles from "../section.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("decks") };
}

export default async function DecksPage() {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");

  return (
    <section aria-label={nav("decks")} className={styles.section}>
      <SectionIntro>{t("intro.decks")}</SectionIntro>
      <ComingSoon />
    </section>
  );
}
