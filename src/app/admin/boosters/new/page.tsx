import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { AdminBoosterLoader } from "@/components/Booster/AdminBoosterLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Boosters");
  return { title: t("adminAddTitle") };
}

export default async function AdminNewBoosterPage({
  searchParams,
}: PageProps<"/admin/boosters/new">) {
  const t = await getTranslations("Boosters");
  const entryId = searchParams.then((p) => (typeof p.entry === "string" ? p.entry : ""));
  return (
    <>
      <BackLink href="/admin/players">{t("backToPlayers")}</BackLink>
      <h1>{t("adminAddTitle")}</h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <AdminBoosterLoader entryId={entryId} />
      </Suspense>
    </>
  );
}
