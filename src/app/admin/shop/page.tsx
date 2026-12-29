import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { ShopTermsForm } from "@/components/Entry/ShopTermsForm";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { listShopsWithTerms } from "@/server/entries/service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ShopAdmin");
  return { title: t("title") };
}

export default async function ShopPage() {
  const t = await getTranslations("ShopAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <ShopContent />
      </Suspense>
    </>
  );
}

async function ShopContent() {
  const t = await getTranslations("ShopAdmin");
  const format = await getFormatter();
  const shops = await allowedShops("shop.manage");
  if (shops !== "all" && shops.length === 0) return <NoAccess />;
  const list = (await listShopsWithTerms(getDb())).filter(
    (s) => shops === "all" || shops.includes(s.id),
  );
  return (
    <>
      {list.map((shop) => (
        <section key={shop.id} aria-label={shop.name}>
          <h2>{shop.name}</h2>
          <p>
            {shop.termsUpdatedAt
              ? t("version", {
                  date: format.dateTime(shop.termsUpdatedAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                })
              : t("noTerms")}
          </p>
          <ShopTermsForm shopId={shop.id} initial={shop.termsMd} />
        </section>
      ))}
    </>
  );
}
