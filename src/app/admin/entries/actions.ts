"use server";

// Decyzje adminów o zgłoszeniach.
// Gracz (zatwierdzenie, odrzucenie): entries.approve, czyli admin główny i organizator.
// Talia (zatwierdzenie, odesłanie wyboru) i „widziane”: entries.starter, także admin pomocniczy.

import { revalidatePath } from "next/cache";

import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import type { Action } from "@/server/auth/permissions";
import {
  EntryError,
  approveEntry,
  approveStarter,
  entryShop,
  markSpectatorsSeen,
  rejectEntry,
  returnStarter,
  type EntryErrorCode,
} from "@/server/entries/service";

export type DecisionState =
  | null
  | {
      status: "done";
      what: "approved" | "rejected" | "starter-approved" | "starter-returned" | "seen";
    }
  | { status: "failed"; code: EntryErrorCode | "access-denied" | "unexpected" };

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

async function decide(
  formData: FormData,
  action: Action,
  run: (entryId: string, actorId: string) => Promise<void>,
  what: Extract<DecisionState, { status: "done" }>["what"],
): Promise<DecisionState> {
  try {
    const entryId = text(formData, "entryId");
    const shop = await entryShop(getDb(), entryId);
    if (!shop) throw new EntryError("not-found");
    const user = await requirePermission(action, { shopId: shop.shopId });
    await run(entryId, user.profileId);
    revalidatePath("/admin", "layout");
    revalidatePath("/leagues", "layout");
    return { status: "done", what };
  } catch (error) {
    if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
    if (error instanceof EntryError) return { status: "failed", code: error.code };
    console.error(error);
    return { status: "failed", code: "unexpected" };
  }
}

export async function approveEntryAction(_s: DecisionState, formData: FormData) {
  const withStarter = text(formData, "withStarter") === "true";
  return decide(
    formData,
    "entries.approve",
    (entryId, actorId) => approveEntry(getDb(), { entryId, actorId, withStarter }),
    "approved",
  );
}

export async function rejectEntryAction(_s: DecisionState, formData: FormData) {
  return decide(
    formData,
    "entries.approve",
    (entryId, actorId) => rejectEntry(getDb(), { entryId, actorId, note: text(formData, "note") }),
    "rejected",
  );
}

export async function approveStarterAction(_s: DecisionState, formData: FormData) {
  return decide(
    formData,
    "entries.starter",
    (entryId, actorId) => approveStarter(getDb(), { entryId, actorId }),
    "starter-approved",
  );
}

export async function returnStarterAction(_s: DecisionState, formData: FormData) {
  return decide(
    formData,
    "entries.starter",
    (entryId, actorId) =>
      returnStarter(getDb(), { entryId, actorId, note: text(formData, "note") }),
    "starter-returned",
  );
}

/** „Widziane” dla wszystkich nowych widzów z listy (entryId powtórzone w formularzu). */
export async function markSeenAction(
  _s: DecisionState,
  formData: FormData,
): Promise<DecisionState> {
  const ids = formData.getAll("entryId").filter((v): v is string => typeof v === "string");
  try {
    let actorId: string | null = null;
    const allowed: string[] = [];
    for (const id of ids) {
      const shop = await entryShop(getDb(), id);
      if (!shop) continue;
      const user = await requirePermission("entries.starter", { shopId: shop.shopId });
      actorId = user.profileId;
      allowed.push(id);
    }
    if (actorId) await markSpectatorsSeen(getDb(), { entryIds: allowed, actorId });
    revalidatePath("/admin", "layout");
    return { status: "done", what: "seen" };
  } catch (error) {
    if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
    console.error(error);
    return { status: "failed", code: "unexpected" };
  }
}
