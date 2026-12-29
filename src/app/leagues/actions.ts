"use server";

// Akcje gracza: zgłoszenie do sezonu, wycofanie, wybór talii startowej.
// Działają w imieniu zalogowanego użytkownika (do kroku 5: konta testowego).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth/current-user";
import {
  EntryError,
  chooseStarter,
  submitEntry,
  withdrawEntry,
  type EntryErrorCode,
} from "@/server/entries/service";

export type EntryActionState =
  null | { status: "done" } | { status: "failed"; code: EntryErrorCode | "sign-in" | "unexpected" };

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function failure(error: unknown): EntryActionState {
  if (error instanceof EntryError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

export async function submitEntryAction(
  _state: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  const back = text(formData, "back");
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    await submitEntry(getDb(), {
      seasonId: text(formData, "seasonId"),
      profileId: user.profileId,
      role: text(formData, "role") === "spectator" ? "spectator" : "player",
      officialId: text(formData, "officialId"),
      officialNick: text(formData, "officialNick"),
      starterId: text(formData, "starterId") || null,
      acceptTerms: text(formData, "acceptTerms") === "on",
      spectatorConfirmed: text(formData, "spectatorConfirmed") === "on",
    });
    revalidatePath("/leagues", "layout");
    revalidatePath("/admin", "layout");
  } catch (error) {
    return failure(error);
  }
  // Po zgłoszeniu wracamy na stronę ligi, gdzie widać status.
  redirect(back.startsWith("/leagues/") ? back : "/leagues");
}

export async function withdrawEntryAction(
  _state: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    await withdrawEntry(getDb(), { entryId: text(formData, "entryId"), profileId: user.profileId });
    revalidatePath("/leagues", "layout");
    revalidatePath("/admin", "layout");
    return { status: "done" };
  } catch (error) {
    return failure(error);
  }
}

export async function chooseStarterAction(
  _state: EntryActionState,
  formData: FormData,
): Promise<EntryActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    await chooseStarter(getDb(), {
      entryId: text(formData, "entryId"),
      profileId: user.profileId,
      starterId: text(formData, "starterId"),
    });
    revalidatePath("/leagues", "layout");
    revalidatePath("/admin", "layout");
    return { status: "done" };
  } catch (error) {
    return failure(error);
  }
}
