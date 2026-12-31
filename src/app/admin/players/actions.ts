"use server";

// Panel → Gracze. Uprawnienie players.manage w sklepie (admin główny, organizator).
// Profil bez konta zmienia tylko sklep, który go założył.

import { revalidatePath } from "next/cache";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { EntryError, addEntryByAdmin } from "@/server/entries/service";
import { PlayerError, createPlayer, managedShop, updatePlayer } from "@/server/players/service";
import {
  SettingsError,
  adminRequireNicknameChange,
  adminSetGameIds,
  playerShopGames,
} from "@/server/accounts/settings";
import { can, warsawToday } from "@/server/auth/permissions";
import { ClaimError, createClaimCode } from "@/server/accounts/claim";
import { LinkError, ownershipConflict, revokeLink } from "@/server/accounts/links";
import { getCurrentUser } from "@/server/auth/current-user";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (
    error instanceof PlayerError ||
    error instanceof EntryError ||
    error instanceof SettingsError ||
    error instanceof LinkError
  ) {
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

/**
 * Gracz z kontem: admin główny albo organizator sklepu, w którego lidze gracz ma zgłoszenie
 * (opcjonalnie w lidze danej gry). Nikt nie poprawia w ten sposób samego siebie.
 */
async function forAccountPlayer(profileId: string, gameId?: string) {
  const user = await getCurrentUser();
  if (!user) throw new AdminAccessError();
  const conflict = await ownershipConflict(getDb(), user.profileId, profileId);
  if (conflict) throw new PlayerError(conflict === "own" ? "own-profile" : "linked-account");
  const places = (await playerShopGames(getDb(), profileId)).filter(
    (p) => !gameId || p.gameId === gameId,
  );
  const today = warsawToday();
  if (!places.some((p) => can(user, "players.manage", today, { shopId: p.shopId }))) {
    throw new AdminAccessError();
  }
  return user.profileId;
}

export async function adminGameIdsAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const profileId = text(formData, "profileId");
    const gameId = text(formData, "gameId");
    const actorId = await forAccountPlayer(profileId, gameId);
    await adminSetGameIds(getDb(), {
      profileId,
      gameId,
      officialId: text(formData, "officialId"),
      officialNick: text(formData, "officialNick"),
      reason: text(formData, "reason"),
      actorId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function adminNicknameAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const profileId = text(formData, "profileId");
    const actorId = await forAccountPlayer(profileId);
    await adminRequireNicknameChange(getDb(), {
      profileId,
      required: text(formData, "required") === "true",
      reason: text(formData, "reason"),
      actorId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

/** Rozłączenie kont powiązanych: tylko admin główny, z powodem w logu (12.63). */
export async function revokeLinkAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await requirePermission("links.manage");
    await revokeLink(getDb(), {
      linkId: text(formData, "linkId"),
      reason: text(formData, "reason"),
      actorId: user.profileId,
    });
    refresh();
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export type ClaimCodeFormState =
  null | { status: "done"; code: string; expiresAt: string } | { status: "failed"; code: string };

/** Kod do przejęcia profilu bez konta (12.64). Kod wraca tylko w tej odpowiedzi. */
export async function claimCodeAction(
  _s: ClaimCodeFormState,
  formData: FormData,
): Promise<ClaimCodeFormState> {
  try {
    const { profileId, actorId } = await forManagedProfile(formData);
    const { code, expiresAt } = await createClaimCode(getDb(), { profileId, actorId });
    refresh();
    return { status: "done", code, expiresAt: expiresAt.toISOString() };
  } catch (error) {
    if (error instanceof ClaimError) return { status: "failed", code: error.code };
    const state = fail(error);
    return state?.status === "failed" ? state : { status: "failed", code: "unexpected" };
  }
}
