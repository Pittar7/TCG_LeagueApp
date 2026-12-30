"use server";

// Terminy turniejów. Uprawnienie tournaments.manage w sklepie ligi (admin główny, organizator).

import { revalidatePath } from "next/cache";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import {
  TournamentError,
  createTournament,
  deleteTournament,
  seasonShop,
  tournamentScope,
  updateTournament,
} from "@/server/tournaments/service";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof TournamentError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

function fields(formData: FormData) {
  return {
    day: text(formData, "day"),
    time: text(formData, "time"),
    name: text(formData, "name"),
    opensBoosterPeriod: text(formData, "opensBoosterPeriod") === "on",
    confirmed: text(formData, "confirmed") === "on",
  };
}

function refresh() {
  revalidatePath("/", "layout");
}

export async function createTournamentAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const seasonId = text(formData, "seasonId");
    const season = await seasonShop(getDb(), seasonId);
    if (!season) throw new TournamentError("not-found");
    const user = await requirePermission("tournaments.manage", { shopId: season.shopId });
    await createTournament(getDb(), { seasonId, ...fields(formData), actorId: user.profileId });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

async function forTournament(formData: FormData) {
  const id = text(formData, "id");
  const scope = await tournamentScope(getDb(), id);
  if (!scope) throw new TournamentError("not-found");
  const user = await requirePermission("tournaments.manage", { shopId: scope.shopId });
  return { id, scope, actorId: user.profileId };
}

export async function updateTournamentAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { id, scope, actorId } = await forTournament(formData);
    await updateTournament(getDb(), { id, seasonId: scope.seasonId, ...fields(formData), actorId });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteTournamentAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { id, actorId } = await forTournament(formData);
    await deleteTournament(getDb(), {
      id,
      confirmed: text(formData, "confirmed") === "on",
      actorId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}
