import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/ComingSoon/ComingSoon";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("boosters") };
}

export default async function BoostersPage() {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");

  return (
    <section aria-label={nav("boosters")}>
      <ComingSoon text={t("boostersLead")} />
    </section>
  );
}
