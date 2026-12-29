import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { JoinForm } from "@/components/Entry/JoinForm";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { canSubmit, entriesOpen } from "@/server/entries/rules";
import { getMyEntry, getOfficialId, shopTermsFor } from "@/server/entries/service";
import { getLeagueBySlug, leagueOverview } from "@/server/seasons/service";
import { getStarter } from "@/server/starters/service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Entry");
  return { title: t("joinTitle") };
}

export default async function JoinPage({ params }: PageProps<"/leagues/[shop]/[league]/join">) {
  const t = await getTranslations("Entry");
  return (
    <>
      <Suspense>
        <Back params={params} />
      </Suspense>
      <PageHeader title={t("joinTitle")} lead={t("joinLead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <JoinContent params={params} />
      </Suspense>
    </>
  );
}

async function Back({ params }: Pick<PageProps<"/leagues/[shop]/[league]/join">, "params">) {
  const { shop, league } = await params;
  const nav = await getTranslations("Nav");
  return (
    <BackLink href={`/leagues/${shop}/${league}`} overHeader>
      {nav("leagues")}
    </BackLink>
  );
}

async function JoinContent({ params }: Pick<PageProps<"/leagues/[shop]/[league]/join">, "params">) {
  await connection();
  const t = await getTranslations("Entry");
  const { shop, league: leagueSlug } = await params;
  const league = await getLeagueBySlug(getDb(), shop, leagueSlug);
  if (!league) notFound();
  const { season, starters } = await leagueOverview(getDb(), league);
  const back = `/leagues/${shop}/${leagueSlug}`;

  if (!season || !entriesOpen(season.status)) return <p>{t("closed")}</p>;
  const user = await getCurrentUser();
  if (!user) return <p>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>;
  const existing = await getMyEntry(getDb(), season.id, user.profileId);
  if (!canSubmit(existing)) return <p>{t("alreadyEntered")}</p>;

  const [official, terms, details] = await Promise.all([
    getOfficialId(getDb(), user.profileId, league.gameId),
    shopTermsFor(getDb(), league.shopId, user.profileId),
    Promise.all(starters.map((s) => getStarter(getDb(), s.id))),
  ]);

  return (
    <JoinForm
      seasonId={season.id}
      seasonActive={season.status === "active"}
      back={back}
      starters={details
        .filter((d) => d !== null)
        .map((d) => ({ id: d.id, name: d.name, kind: d.kind, total: d.total }))}
      officialId={official?.officialId ?? ""}
      officialNick={official?.officialNick ?? ""}
      termsMd={terms.accepted ? "" : terms.termsMd}
    />
  );
}
