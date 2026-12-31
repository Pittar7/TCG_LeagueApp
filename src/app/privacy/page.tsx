import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Markdown } from "@/components/Markdown/Markdown";
import { PRIVACY_POLICY_VERSION } from "@/config/legal";
import { legalText } from "@/content/legal";
import { PageHeader } from "@/components/PageHeader/PageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.privacy");
  return { title: t("title") };
}

export default async function PrivacyPage() {
  const t = await getTranslations("Pages.privacy");

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <p>{t("version", { version: PRIVACY_POLICY_VERSION })}</p>
      <Markdown>{legalText("privacy", await getLocale())}</Markdown>
    </>
  );
}
