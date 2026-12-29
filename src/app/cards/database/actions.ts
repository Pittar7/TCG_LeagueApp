"use server";

// Akcje admina na kartach: poprawki, ukrywanie, usuwanie. Każda sprawdza dostęp.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import {
  CardRuleError,
  deleteCard,
  saveCardCorrections,
  setCardHidden,
  type CardRuleErrorCode,
  type FieldChange,
} from "@/server/card-rules/service";

const GAME_SLUG = "eoa";

export type CardAdminState =
  | null
  | { status: "saved" | "hidden" | "unhidden" | "deleted" }
  | { status: "failed"; code: CardRuleErrorCode | "access-denied" | "unexpected"; field?: string };

function failure(error: unknown): CardAdminState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof CardRuleError)
    return { status: "failed", code: error.code, field: error.detail };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function refresh() {
  revalidatePath("/cards/database", "layout");
}

/**
 * Zapisuje poprawki karty. Formularz wysyła dla każdego pola:
 * mode:<pole> = "keep" | "set" | "revert" i wartość value:<pole>.
 */
export async function saveCorrectionsAction(
  _state: CardAdminState,
  formData: FormData,
): Promise<CardAdminState> {
  try {
    const user = await requirePermission("cards.manage");
    const changes: FieldChange[] = [];
    for (const field of getGame(GAME_SLUG).editableCardFields) {
      const mode = text(formData, `mode:${field.key}`);
      if (mode === "revert") changes.push({ field: field.key, raw: null });
      if (mode === "set") {
        const raw =
          field.kind === "multiChoice"
            ? formData
                .getAll(`value:${field.key}`)
                .filter((v): v is string => typeof v === "string")
            : text(formData, `value:${field.key}`);
        changes.push({ field: field.key, raw });
      }
    }
    if (changes.length > 0) {
      await saveCardCorrections(getDb(), {
        gameSlug: GAME_SLUG,
        cardName: text(formData, "cardName"),
        changes,
        reason: text(formData, "reason"),
        actorId: user.profileId,
      });
    }
    refresh();
    return { status: "saved" };
  } catch (error) {
    return failure(error);
  }
}

export async function setHiddenAction(
  _state: CardAdminState,
  formData: FormData,
): Promise<CardAdminState> {
  try {
    const user = await requirePermission("cards.manage");
    const hidden = text(formData, "hidden") === "true";
    await setCardHidden(getDb(), {
      gameSlug: GAME_SLUG,
      cardName: text(formData, "cardName"),
      hidden,
      reason: text(formData, "reason"),
      actorId: user.profileId,
    });
    refresh();
    return { status: hidden ? "hidden" : "unhidden" };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteCardAction(
  _state: CardAdminState,
  formData: FormData,
): Promise<CardAdminState> {
  try {
    const user = await requirePermission("cards.delete");
    await deleteCard(getDb(), {
      gameSlug: GAME_SLUG,
      cardName: text(formData, "cardName"),
      actorId: user.profileId,
    });
    refresh();
  } catch (error) {
    return failure(error);
  }
  // Karty już nie ma: wracamy do Bazy kart (redirect poza try, bo działa przez wyjątek).
  redirect("/cards/database");
}
