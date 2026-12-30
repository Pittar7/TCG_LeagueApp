"use server";

// Zapis sezonu. Uprawnienie: seasons.manage w sklepie ligi (admin główny albo organizator).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import {
  SEASON_FORMATS,
  SEASON_STATUSES,
  STARTER_POLICIES,
  type SeasonFormat,
  type SeasonStatus,
  type StarterPolicy,
} from "@/server/seasons/rules";
import {
  SeasonError,
  getLeague,
  getSeason,
  saveSeason,
  type SeasonErrorCode,
} from "@/server/seasons/service";

export type SeasonActionState = null | {
  status: "failed";
  code: SeasonErrorCode | "access-denied" | "unexpected";
};

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

const list = (formData: FormData, key: string) =>
  formData.getAll(key).filter((v): v is string => typeof v === "string");

function oneOf<T extends string>(value: string, options: readonly T[], fallback: T): T {
  return (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

export async function saveSeasonAction(
  _state: SeasonActionState,
  formData: FormData,
): Promise<SeasonActionState> {
  let seasonId: string;
  try {
    const id = text(formData, "id") || undefined;
    // Liga sezonu: przy zmianie z bazy, przy nowym z formularza.
    const leagueId = id ? (await getSeason(getDb(), id))?.leagueId : text(formData, "leagueId");
    const league = leagueId ? await getLeague(getDb(), leagueId) : null;
    if (!league) throw new SeasonError("not-found");
    const user = await requirePermission("seasons.manage", { shopId: league.shopId });

    seasonId = await saveSeason(getDb(), {
      id,
      leagueId: league.id,
      name: text(formData, "name"),
      status: oneOf<SeasonStatus>(text(formData, "status"), SEASON_STATUSES, "draft"),
      format: oneOf<SeasonFormat>(text(formData, "format"), SEASON_FORMATS, "collection"),
      startsOn: text(formData, "startsOn"),
      endsOn: text(formData, "endsOn"),
      starterPolicy: oneOf<StarterPolicy>(
        text(formData, "starterPolicy"),
        STARTER_POLICIES,
        "official",
      ),
      requireOfficialDeckRules: text(formData, "requireOfficialDeckRules") === "on",
      boosterMode:
        text(formData, "boosterMode") === "every_weeks" ? "every_weeks" : "per_tournament",
      boosterQty: Number(text(formData, "boosterQty")),
      boosterEveryWeeks: Number(text(formData, "boosterEveryWeeks")),
      rulesMd: text(formData, "rulesMd"),
      setIds: list(formData, "setIds"),
      starterIds: list(formData, "starterIds"),
      reason: text(formData, "reason"),
      actorId: user.profileId,
    });
    revalidatePath("/admin/seasons", "layout");
    revalidatePath("/leagues", "layout");
  } catch (error) {
    if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
    if (error instanceof SeasonError) return { status: "failed", code: error.code };
    console.error(error);
    return { status: "failed", code: "unexpected" };
  }
  redirect(`/admin/seasons/${seasonId}?saved=1`);
}
