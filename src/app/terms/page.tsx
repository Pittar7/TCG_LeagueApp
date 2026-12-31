import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Markdown } from "@/components/Markdown/Markdown";
import { APP_TERMS_VERSION } from "@/config/legal";
import { legalText } from "@/content/legal";
import { PageHeader } from "@/components/PageHeader/PageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.terms");
  return { title: t("title") };
}

export default async function TermsPage() {
  const t = await getTranslations("Pages.terms");

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <p>{t("version", { version: APP_TERMS_VERSION })}</p>
      <Markdown>{legalText("terms", await getLocale())}</Markdown>
    </>
  );
}
