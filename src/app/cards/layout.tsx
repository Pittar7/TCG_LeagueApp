import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { CardsSubNav, CardsSubNavLinks } from "@/components/SubNav/SubNav";
import { Suspense } from "react";

/**
 * Wspólny nagłówek sekcji Karty z podzakładkami.
 * Slot modal pokazuje kartę w okienku nad Bazą kart (folder @modal).
 */
export default async function CardsLayout({ children, modal }: LayoutProps<"/cards">) {
  const t = await getTranslations("Pages.cards");

  return (
    <>
      <PageHeader title={t("title")}>
        <Suspense fallback={<CardsSubNavLinks pathname={null} />}>
          <CardsSubNav />
        </Suspense>
      </PageHeader>
      {children}
      {modal}
    </>
  );
}
