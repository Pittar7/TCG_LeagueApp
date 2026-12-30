"use server";

// Poprawki potwierdzonych boosterów i dodatkowe boostery (specyfikacja 11.1, 5.3, 12.59).
// Uprawnienia w sklepie: boosters.approve (decyzja o pomyłce), boosters.enter (poprawka admina),
// boosters.grant (prośby i przyznawanie). Nikt nie decyduje we własnej sprawie (sprawdza serwis).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import {
  adminCorrect,
  approveCorrection,
  closeCorrection,
  correctionShop,
  createRequest,
  decideRequest,
  entryScope,
  grantBoosters,
  grantScope,
  reportMistake,
  requestScope,
  revokeGrant,
} from "@/server/boosters/extras";
import type { BoosterCardLine } from "@/server/boosters/rules";
import { BoosterError, getBooster } from "@/server/boosters/service";
import type { BoosterActionState } from "./actions";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function parseCards(raw: string): BoosterCardLine[] {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (v): v is BoosterCardLine => typeof v?.cardId === "string" && typeof v?.count === "number",
      )
      .slice(0, 300);
  } catch {
    return [];
  }
}

function failBooster(error: unknown): BoosterActionState {
  if (error instanceof BoosterError) return { status: "failed", code: error.code };
  if (error instanceof AdminAccessError) return { status: "failed", code: "not-approver" };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

function failForm(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof BoosterError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

// ── Poprawki ─────────────────────────────────────────────────────────────────

/** Gracz zgłasza pomyłkę albo admin poprawia od razu (pole „mode”). */
export async function saveCorrectionAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const id = text(formData, "id");
  const admin = text(formData, "mode") === "admin";
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    const input = {
      openingId: id,
      cards: parseCards(text(formData, "cards")),
      reason: text(formData, "reason"),
      actorId: user.profileId,
    };
    if (admin) {
      const booster = await getBooster(getDb(), id);
      if (!booster) return { status: "failed", code: "not-found" };
      await requirePermission("boosters.enter", { shopId: booster.shopId });
      await adminCorrect(getDb(), input);
    } else {
      await reportMistake(getDb(), input);
    }
  } catch (error) {
    return failBooster(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${id}?done=${admin ? "corrected" : "mistake"}`);
}

/** Decyzja o zgłoszonej pomyłce: zatwierdź / odrzuć (admin) albo wycofaj (gracz). */
export async function decideCorrectionAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const correctionId = text(formData, "correctionId");
  const as = text(formData, "as");
  let boosterId = "";
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    const shopId = await correctionShop(getDb(), correctionId);
    if (!shopId) return { status: "failed", code: "not-found" };
    if (as === "approve" || as === "reject") {
      await requirePermission("boosters.approve", { shopId });
    }
    boosterId = text(formData, "boosterId");
    if (as === "approve") {
      await approveCorrection(getDb(), { correctionId, actorId: user.profileId });
    } else {
      await closeCorrection(getDb(), {
        correctionId,
        actorId: user.profileId,
        note: text(formData, "note"),
        as: as === "reject" ? "reject" : "withdraw",
      });
    }
  } catch (error) {
    return failBooster(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${boosterId}?done=correction-${as}`);
}

// ── Dodatkowe boostery ───────────────────────────────────────────────────────

export async function createRequestAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    await createRequest(getDb(), {
      entryId: text(formData, "entryId"),
      qty: Number(text(formData, "qty")),
      reason: text(formData, "reason"),
      actorId: user.profileId,
    });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return failForm(error);
  }
}

export async function withdrawRequestAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    await decideRequest(getDb(), {
      requestId: text(formData, "requestId"),
      actorId: user.profileId,
      as: "withdraw",
    });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return failForm(error);
  }
}

export async function decideRequestAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const requestId = text(formData, "requestId");
    const scope = await requestScope(getDb(), requestId);
    if (!scope) return { status: "failed", code: "not-found" };
    const user = await requirePermission("boosters.grant", { shopId: scope.shopId });
    const as = text(formData, "as") === "approve" ? "approve" : "reject";
    await decideRequest(getDb(), {
      requestId,
      actorId: user.profileId,
      as,
      qty: Number(text(formData, "qty")),
      note: text(formData, "note"),
    });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return failForm(error);
  }
}

export async function grantBoostersAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const entryId = text(formData, "entryId");
    const scope = await entryScope(getDb(), entryId);
    if (!scope) return { status: "failed", code: "not-found" };
    const user = await requirePermission("boosters.grant", { shopId: scope.shopId });
    await grantBoosters(getDb(), {
      entryId,
      qty: Number(text(formData, "qty")),
      note: text(formData, "note"),
      actorId: user.profileId,
    });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return failForm(error);
  }
}

export async function revokeGrantAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const grantId = text(formData, "grantId");
    const scope = await grantScope(getDb(), grantId);
    if (!scope) return { status: "failed", code: "not-found" };
    const user = await requirePermission("boosters.grant", { shopId: scope.shopId });
    await revokeGrant(getDb(), { grantId, note: text(formData, "note"), actorId: user.profileId });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return failForm(error);
  }
}
