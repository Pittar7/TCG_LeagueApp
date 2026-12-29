import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { CardsSubNav } from "@/components/SubNav/SubNav";

/** Wspólny nagłówek sekcji Karty z podzakładkami. */
export default async function CardsLayout({ children }: LayoutProps<"/cards">) {
  const t = await getTranslations("Pages.cards");

  return (
    <>
      <PageHeader title={t("title")}>
        <CardsSubNav />
      </PageHeader>
      {children}
    </>
  );
}
