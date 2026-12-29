import { getTranslations } from "next-intl/server";
import { LinkTiles } from "@/components/LinkTiles/LinkTiles";
import { navItemsFor } from "@/config/navigation";

/** Kafelki szybkiego przejścia do sekcji, na stronie startowej. */
export async function QuickLinks() {
  const nav = await getTranslations("Nav");
  const t = await getTranslations("QuickLinks");

  return (
    <LinkTiles
      items={navItemsFor(false).map((item) => ({
        href: item.href,
        title: nav(item.key),
        text: t(item.key),
      }))}
    />
  );
}
