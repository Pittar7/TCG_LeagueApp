"use server";

// Akcje talii startowych. Oficjalne startery: admin główny. Gotowe talie: admini sklepu.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import {
  StarterError,
  getStarter,
  saveStarter,
  setStarterArchived,
  type StarterErrorCode,
  type StarterKind,
} from "@/server/starters/service";

const GAME_SLUG = "eoa";
const LIST_PATH = "/admin/starters";

export type StarterActionState =
  | null
  | { status: "archived" | "restored" }
  | { status: "failed"; code: StarterErrorCode | "access-denied" | "unexpected" };

function failure(error: unknown): StarterActionState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof StarterError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

/** Uprawnienie do talii danego rodzaju w danym sklepie. */
function requireFor(kind: StarterKind, shopId: string | null) {
  return kind === "official"
    ? requirePermission("starters.official")
    : requirePermission("starters.custom", { shopId: shopId ?? "" });
}

export async function saveStarterAction(
  _state: StarterActionState,
  formData: FormData,
): Promise<StarterActionState> {
  let starterId: string;
  try {
    const id = text(formData, "id") || undefined;
    let kind: StarterKind = text(formData, "kind") === "official" ? "official" : "custom";
    let shopId: string | null = text(formData, "shopId") || null;
    if (id) {
      // Przy zmianie rodzaj i sklep bierzemy z bazy, nie z formularza.
      const existing = await getStarter(getDb(), id);
      if (!existing) throw new StarterError("not-found");
      kind = existing.kind;
      shopId = existing.shopId;
    }
    const user = await requireFor(kind, shopId);

    let cards: { cardId: string; count: number }[] = [];
    try {
      const parsed: unknown = JSON.parse(text(formData, "cards") || "[]");
      if (Array.isArray(parsed)) {
        cards = parsed.map((e) => ({ cardId: String(e?.cardId), count: Number(e?.count) }));
      }
    } catch {
      throw new StarterError("invalid-cards");
    }

    starterId = await saveStarter(getDb(), {
      gameSlug: GAME_SLUG,
      id,
      kind,
      shopId,
      name: text(formData, "name"),
      description: text(formData, "description"),
      cards,
      actorId: user.profileId,
    });
    revalidatePath(LIST_PATH, "layout");
  } catch (error) {
    return failure(error);
  }
  redirect(`${LIST_PATH}/${starterId}?saved=1`);
}

export async function setStarterArchivedAction(
  _state: StarterActionState,
  formData: FormData,
): Promise<StarterActionState> {
  try {
    const id = text(formData, "id");
    const archived = text(formData, "archived") === "true";
    const existing = await getStarter(getDb(), id);
    if (!existing) throw new StarterError("not-found");
    const user = await requireFor(existing.kind, existing.shopId);
    await setStarterArchived(getDb(), { id, archived, actorId: user.profileId });
    revalidatePath(LIST_PATH, "layout");
    return { status: archived ? "archived" : "restored" };
  } catch (error) {
    return failure(error);
  }
}
