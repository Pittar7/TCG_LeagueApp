"use server";

// Akcje strony „Poprawki kart”: odwołanie reguły i wyczyszczenie bazy kart.

import { revalidatePath } from "next/cache";

import { getDb } from "@/db";
import { AdminAccessError, assertAdminToolsAllowed } from "@/server/admin-access";
import {
  CardRuleError,
  clearCardDatabase,
  revokeRule,
  type CardRuleErrorCode,
} from "@/server/card-rules/service";

const GAME_SLUG = "eoa";

export type RulesActionState =
  | null
  | { status: "revoked" }
  | { status: "cleared"; counts: { cards: number; printings: number; sets: number } }
  | { status: "failed"; code: CardRuleErrorCode | "access-denied" | "unexpected" };

function failure(error: unknown): RulesActionState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof CardRuleError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

function refresh() {
  revalidatePath("/admin/cards", "layout");
  revalidatePath("/cards/database", "layout");
}

export async function revokeRuleAction(
  _state: RulesActionState,
  formData: FormData,
): Promise<RulesActionState> {
  try {
    assertAdminToolsAllowed();
    const ruleId = formData.get("ruleId");
    await revokeRule(getDb(), { ruleId: typeof ruleId === "string" ? ruleId : "" });
    refresh();
    return { status: "revoked" };
  } catch (error) {
    return failure(error);
  }
}

export async function clearDatabaseAction(
  _state: RulesActionState,
  formData: FormData,
): Promise<RulesActionState> {
  try {
    assertAdminToolsAllowed();
    const confirmName = formData.get("confirmName");
    const counts = await clearCardDatabase(getDb(), {
      gameSlug: GAME_SLUG,
      confirmName: typeof confirmName === "string" ? confirmName : "",
    });
    refresh();
    return { status: "cleared", counts };
  } catch (error) {
    return failure(error);
  }
}
