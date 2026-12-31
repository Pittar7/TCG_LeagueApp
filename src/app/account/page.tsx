import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AccountActions } from "@/components/AccountStatus/AccountActions";
import { AccountStatus } from "@/components/AccountStatus/AccountStatus";
import { ComingSoon } from "@/components/ComingSoon/ComingSoon";
import { PageHeader } from "@/components/PageHeader/PageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.account");
  return { title: t("title") };
}

export default async function AccountPage() {
  const t = await getTranslations("Pages.account");

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense>
        <AccountStatus />
        <AccountActions />
      </Suspense>
      <ComingSoon />
    </>
  );
}
