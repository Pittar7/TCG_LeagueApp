import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { AccountSubNav, AccountSubNavLinks } from "@/components/SubNav/SubNav";

/** Nagłówek Konta z podzakładkami: Profil, Moje gry, Wygląd, Bezpieczeństwo (12.62). */
export default async function AccountLayout({ children }: LayoutProps<"/account">) {
  const t = await getTranslations("Pages.account");
  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")}>
        <Suspense fallback={<AccountSubNavLinks pathname={null} />}>
          <AccountSubNav />
        </Suspense>
      </PageHeader>
      {children}
    </>
  );
}
