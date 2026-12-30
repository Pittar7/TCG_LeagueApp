import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { getDb } from "@/db";
import { isAllowed } from "@/server/admin-access";
import { getLeague, getSeason, setsForGame, startersForLeague } from "@/server/seasons/service";
import { SeasonForm } from "./SeasonForm";

type Props =
  | { mode: "new"; leagueId: Promise<string> }
  | { mode: "edit"; id: Promise<string>; saved: Promise<boolean> };

/** Dane formularza sezonu i sprawdzenie uprawnień (seasons.manage w sklepie ligi). W Suspense. */
export async function SeasonFormLoader(props: Props) {
  await connection();
  const db = getDb();
  const season = props.mode === "edit" ? await getSeason(db, await props.id) : null;
  if (props.mode === "edit" && !season) notFound();
  const league = await getLeague(
    db,
    season?.leagueId ?? (props.mode === "new" ? await props.leagueId : ""),
  );
  if (!league) notFound();
  if (!(await isAllowed("seasons.manage", { shopId: league.shopId }))) return <NoAccess />;

  const [sets, starters] = await Promise.all([
    setsForGame(db, league.gameId),
    startersForLeague(db, league),
  ]);

  return (
    <SeasonForm
      key={season?.id ?? `new-${league.id}`}
      leagueName={`${league.name} · ${league.shopName}`}
      sets={sets}
      starters={starters}
      saved={props.mode === "edit" ? await props.saved : false}
      initial={
        season
          ? {
              id: season.id,
              leagueId: league.id,
              name: season.name,
              status: season.status,
              savedStatus: season.status,
              format: season.format,
              startsOn: season.startsOn ?? "",
              endsOn: season.endsOn ?? "",
              starterPolicy: season.starterPolicy,
              requireOfficialDeckRules: season.requireOfficialDeckRules,
              boosterMode: season.boosterMode,
              boosterQty: season.boosterQty,
              boosterEveryWeeks: season.boosterEveryWeeks,
              rulesMd: season.rulesMd,
              setIds: season.setIds,
              starterIds: season.starterIds,
            }
          : {
              leagueId: league.id,
              name: "",
              status: "draft",
              savedStatus: null,
              format: "collection",
              startsOn: "",
              endsOn: "",
              starterPolicy: "official",
              requireOfficialDeckRules: false,
              boosterMode: "per_tournament",
              boosterQty: 1,
              boosterEveryWeeks: 2,
              rulesMd: "",
              // Nowy sezon: domyślnie wszystkie dodatki i wszystkie talie zgodne z zasadą.
              setIds: sets.map((s) => s.id),
              starterIds: null,
            }
      }
    />
  );
}
