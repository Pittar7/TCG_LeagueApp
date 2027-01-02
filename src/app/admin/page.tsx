import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LinkTiles } from "@/components/LinkTiles/LinkTiles";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { allowedShops, isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import { extrasCount } from "@/server/boosters/extras";
import { approvalCount } from "@/server/boosters/service";
import { pendingCounts } from "@/server/entries/service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.admin");
  return { title: t("title") };
}

/**
 * Panel: kafelki narzędzi admina. Każdy widzi tylko narzędzia, do których ma uprawnienie.
 * Uprawnienia sprawdza każda strona Panelu w swojej części w Suspense (nagłówek strony jest stały),
 * a każda akcja serwera osobno.
 */
export default async function AdminPage() {
  const t = await getTranslations("Pages.admin");

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense>
        <AdminTools />
      </Suspense>
    </>
  );
}

async function AdminTools() {
  const t = await getTranslations("Pages.admin");
  if (!(await isAllowed("admin.panel"))) return <NoAccess />;
  const items = [];
  if (await isAllowed("cards.manage")) {
    items.push(
      {
        href: "/admin/cards/import",
        title: t("tools.cardImport"),
        text: t("tools.cardImportText"),
      },
      { href: "/admin/cards/rules", title: t("tools.cardRules"), text: t("tools.cardRulesText") },
    );
  }
  const starterShops = await allowedShops("starters.custom");
  if ((await isAllowed("starters.official")) || starterShops === "all" || starterShops.length > 0) {
    items.push({
      href: "/admin/starters",
      title: t("tools.starters"),
      text: t("tools.startersText"),
    });
  }
  const seasonShops = await allowedShops("seasons.manage");
  if (seasonShops === "all" || seasonShops.length > 0) {
    items.unshift({
      href: "/admin/seasons",
      title: t("tools.seasons"),
      text: t("tools.seasonsText"),
    });
  }
  const entryShops = await allowedShops("entries.starter");
  if (entryShops === "all" || entryShops.length > 0) {
    const user = await getCurrentUser();
    const counts = await pendingCounts(getDb(), entryShops, user!.profileId);
    const boosters = await approvalCount(
      getDb(),
      user!.profileId,
      await allowedShops("boosters.approve"),
    );
    const extras = await extrasCount(
      getDb(),
      user!.profileId,
      await allowedShops("boosters.approve"),
      await allowedShops("boosters.grant"),
    );
    const total = counts.entries + counts.starters + counts.spectators + boosters + extras;
    items.unshift({
      href: "/admin/entries",
      title: total > 0 ? t("tools.entriesCount", { count: total }) : t("tools.entries"),
      text: t("tools.entriesText"),
    });
  }
  const tournamentShops = await allowedShops("tournaments.manage");
  if (tournamentShops === "all" || tournamentShops.length > 0) {
    items.push({
      href: "/admin/tournaments",
      title: t("tools.tournaments"),
      text: t("tools.tournamentsText"),
    });
  }
  const enterShops = await allowedShops("boosters.enter");
  if (enterShops === "all" || enterShops.length > 0) {
    items.push({
      href: "/admin/boosters",
      title: t("tools.adminBoosters"),
      text: t("tools.adminBoostersText"),
    });
  }
  const shopShops = await allowedShops("shop.manage");
  if (shopShops === "all" || shopShops.length > 0) {
    items.push({ href: "/admin/shop", title: t("tools.shop"), text: t("tools.shopText") });
  }
  const leagueShops = await allowedShops("leagues.manage");
  if (leagueShops === "all" || leagueShops.length > 0) {
    items.push({ href: "/admin/leagues", title: t("tools.leagues"), text: t("tools.leaguesText") });
  }
  const playerShops = await allowedShops("players.manage");
  if (playerShops === "all" || playerShops.length > 0) {
    items.push({ href: "/admin/players", title: t("tools.players"), text: t("tools.playersText") });
  }
  if (await isAllowed("shops.create")) {
    items.push({ href: "/admin/shops", title: t("tools.shops"), text: t("tools.shopsText") });
  }
  if (await isAllowed("roles.manage")) {
    items.push({ href: "/admin/roles", title: t("tools.roles"), text: t("tools.rolesText") });
  }
  if (await isAllowed("logs.view")) {
    items.push({ href: "/admin/logs", title: t("tools.logs"), text: t("tools.logsText") });
  }
  if (items.length === 0) return <p>{t("noTools")}</p>;
  return <LinkTiles items={items} />;
}
