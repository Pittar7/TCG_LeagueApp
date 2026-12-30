"use server";

// Panel → Gracze. Uprawnienie players.manage w sklepie (admin główny, organizator).
// Profil bez konta zmienia tylko sklep, który go założył.

import { revalidatePath } from "next/cache";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { EntryError, addEntryByAdmin } from "@/server/entries/service";
import { PlayerError, createPlayer, managedShop, updatePlayer } from "@/server/players/service";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof PlayerError || error instanceof EntryError) {
    return { status: "failed", code: error.code };
  }
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/leagues", "layout");
}

/** Sprawdza, że profil jest bez konta i należy do sklepu, w którym użytkownik ma uprawnienie. */
async function forManagedProfile(formData: FormData) {
  const profileId = text(formData, "profileId");
  const shopId = await managedShop(getDb(), profileId);
  if (!shopId) throw new PlayerError("not-managed");
  const user = await requirePermission("players.manage", { shopId });
  return { profileId, actorId: user.profileId };
}

export async function createPlayerAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const shopId = text(formData, "shopId");
    const user = await requirePermission("players.manage", { shopId });
    await createPlayer(getDb(), {
      shopId,
      gameId: text(formData, "gameId"),
      nickname: text(formData, "nickname"),
      officialId: text(formData, "officialId"),
      officialNick: text(formData, "officialNick"),
      actorId: user.profileId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function updatePlayerAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { profileId, actorId } = await forManagedProfile(formData);
    await updatePlayer(getDb(), {
      profileId,
      nickname: text(formData, "nickname"),
      gameId: text(formData, "gameId"),
      officialId: text(formData, "officialId"),
      officialNick: text(formData, "officialNick"),
      actorId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function addToSeasonAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const { profileId, actorId } = await forManagedProfile(formData);
    await addEntryByAdmin(getDb(), {
      seasonId: text(formData, "seasonId"),
      profileId,
      starterId: text(formData, "starterId"),
      officialId: text(formData, "officialId"),
      actorId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}
