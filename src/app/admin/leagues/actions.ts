"use server";

// Ligi w Panelu. Uprawnienie leagues.manage w sklepie ligi (admin główny, organizator).

import { revalidatePath } from "next/cache";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { slugify } from "@/server/structure/rules";
import {
  StructureError,
  createLeague,
  deleteLeague,
  leagueShop,
  renameLeague,
  setLeagueArchived,
} from "@/server/structure/service";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof StructureError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/leagues", "layout");
}

async function forLeague(formData: FormData) {
  const id = text(formData, "id");
  const shopId = await leagueShop(getDb(), id);
  if (!shopId) throw new StructureError("not-found");
  const user = await requirePermission("leagues.manage", { shopId });
  return { id, actorId: user.profileId };
}

export async function createLeagueAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const shopId = text(formData, "shopId");
    const user = await requirePermission("leagues.manage", { shopId });
    const name = text(formData, "name");
    await createLeague(getDb(), {
      shopId,
      gameId: text(formData, "gameId"),
      name,
      slug: text(formData, "slug").trim() || slugify(name),
      actorId: user.profileId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function renameLeagueAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { id, actorId } = await forLeague(formData);
    await renameLeague(getDb(), { id, name: text(formData, "name"), actorId });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function archiveLeagueAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { id, actorId } = await forLeague(formData);
    await setLeagueArchived(getDb(), {
      id,
      archived: text(formData, "archived") === "true",
      actorId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteLeagueAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { id, actorId } = await forLeague(formData);
    await deleteLeague(getDb(), { id, actorId });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}
