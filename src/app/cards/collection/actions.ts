"use server";

// Zapis „moich kolorów” w kolekcji. Działa tylko na własnym zgłoszeniu gracza.

import { revalidatePath } from "next/cache";

import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth/current-user";
import { saveMyColors } from "@/server/collection/service";

export type MyColorsState = null | { status: "saved" } | { status: "failed" };

export async function saveMyColorsAction(
  _state: MyColorsState,
  formData: FormData,
): Promise<MyColorsState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed" };
    const reset = formData.get("reset") === "1";
    const colors = reset
      ? []
      : formData.getAll("colors").filter((v): v is string => typeof v === "string");
    const ok = await saveMyColors(getDb(), {
      entryId: String(formData.get("entryId") ?? ""),
      profileId: user.profileId,
      colors,
    });
    if (!ok) return { status: "failed" };
    revalidatePath("/cards/collection");
    return { status: "saved" };
  } catch (error) {
    console.error(error);
    return { status: "failed" };
  }
}
