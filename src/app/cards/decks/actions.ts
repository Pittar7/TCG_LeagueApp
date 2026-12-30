"use server";

// Talie gracza: zapis, kopia, usunięcie. Tylko własne talie zalogowanego gracza.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth/current-user";
import {
  DeckError,
  copyDeck,
  deleteDeck,
  saveDeck,
  type DeckErrorCode,
} from "@/server/decks/service";

const GAME_SLUG = "eoa";

export type DeckActionState = null | {
  status: "failed";
  code: DeckErrorCode | "sign-in" | "unexpected";
};

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function entries(raw: string) {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    return Array.isArray(parsed)
      ? parsed.map((e) => ({ cardId: String(e?.cardId), count: Number(e?.count) }))
      : [];
  } catch {
    throw new DeckError("invalid-cards");
  }
}

function failure(error: unknown): DeckActionState {
  if (error instanceof DeckError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

export async function saveDeckAction(
  _s: DeckActionState,
  formData: FormData,
): Promise<DeckActionState> {
  let id: string;
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    id = await saveDeck(getDb(), {
      id: text(formData, "id") || undefined,
      profileId: user.profileId,
      gameSlug: GAME_SLUG,
      name: text(formData, "name"),
      notes: text(formData, "notes"),
      main: entries(text(formData, "main")),
      sideboard: entries(text(formData, "sideboard")),
    });
    revalidatePath("/cards", "layout");
  } catch (error) {
    return failure(error);
  }
  redirect(`/cards/decks/${id}?saved=1`);
}

export async function copyDeckAction(
  _s: DeckActionState,
  formData: FormData,
): Promise<DeckActionState> {
  let id: string;
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    const t = await getTranslations("Decks");
    id = await copyDeck(getDb(), {
      id: text(formData, "id"),
      profileId: user.profileId,
      gameSlug: GAME_SLUG,
      suffix: t("copySuffix"),
    });
    revalidatePath("/cards", "layout");
  } catch (error) {
    return failure(error);
  }
  redirect(`/cards/decks/${id}`);
}

export async function deleteDeckAction(
  _s: DeckActionState,
  formData: FormData,
): Promise<DeckActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "failed", code: "sign-in" };
    await deleteDeck(getDb(), { id: text(formData, "id"), profileId: user.profileId });
    revalidatePath("/cards", "layout");
  } catch (error) {
    return failure(error);
  }
  redirect("/cards/decks");
}
