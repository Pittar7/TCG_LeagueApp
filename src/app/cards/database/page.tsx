import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/ComingSoon/ComingSoon";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("database") };
}

export default async function DatabasePage() {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");

  return (
    <section aria-label={nav("database")}>
      <ComingSoon text={t("databaseLead")} />
    </section>
  );
}
