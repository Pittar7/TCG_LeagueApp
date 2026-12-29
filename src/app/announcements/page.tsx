import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/ComingSoon/ComingSoon";
import { PageHeader } from "@/components/PageHeader/PageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.announcements");
  return { title: t("title") };
}

export default async function AnnouncementsPage() {
  const t = await getTranslations("Pages.announcements");

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <ComingSoon />
    </>
  );
}
