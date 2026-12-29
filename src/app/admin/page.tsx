import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LinkTiles } from "@/components/LinkTiles/LinkTiles";
import { PageHeader } from "@/components/PageHeader/PageHeader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.admin");
  return { title: t("title") };
}

/** Panel: kafelki narzędzi admina. Kolejne narzędzia dochodzą jako kolejne kafelki. */
export default async function AdminPage() {
  const t = await getTranslations("Pages.admin");

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <LinkTiles
        items={[
          {
            href: "/admin/cards/import",
            title: t("tools.cardImport"),
            text: t("tools.cardImportText"),
          },
        ]}
      />
    </>
  );
}
