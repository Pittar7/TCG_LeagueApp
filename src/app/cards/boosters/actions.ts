"use server";

// Boostery: wpis i poprawki gracza, decyzje świadka.
// Świadkiem jest inny zatwierdzony gracz sezonu albo admin sklepu (boosters.witness).
// Po udanej akcji przekierowanie na stronę boostera z komunikatem (?sent=1, ?done=…).

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { AdminAccessError, isAllowed, requirePermission } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  detectImage,
  type BoosterCardLine,
} from "@/server/boosters/rules";
import {
  BoosterError,
  adminEntryTarget,
  adminReturnBooster,
  createBoosterByAdmin,
  approveBooster,
  confirmBooster,
  createBooster,
  getBooster,
  returnBooster,
  updateBooster,
  withdrawBooster,
  type BoosterErrorCode,
  type NewPhoto,
} from "@/server/boosters/service";
import { savePhoto } from "@/server/photos/storage";

export type BoosterActionState = null | {
  status: "failed";
  // offline: wysłanie nie doszło do serwera (ustawia formularz w przeglądarce)
  code: BoosterErrorCode | "sign-in" | "bad-photo" | "unexpected" | "offline";
};

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): BoosterActionState {
  if (error instanceof BoosterError) return { status: "failed", code: error.code };
  if (error instanceof AdminAccessError) return { status: "failed", code: "not-approver" };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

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

/**
 * Zdjęcia z formularza: sprawdzamy rozmiar i format po bajtach, potem zapisujemy pod nową ścieżką.
 * Gdy zapis wpisu się nie uda, plik zostaje w magazynie bez wpisu (nieszkodliwe, do sprzątania kiedyś).
 */
async function storePhotos(files: File[], entryId: string): Promise<NewPhoto[] | "bad-photo"> {
  const result: NewPhoto[] = [];
  for (const file of files) {
    if (file.size === 0 || file.size > MAX_PHOTO_BYTES) return "bad-photo";
    const bytes = new Uint8Array(await file.arrayBuffer());
    const contentType = detectImage(bytes);
    if (!contentType) return "bad-photo";
    const ext = contentType.split("/")[1];
    const path = `boosters/${entryId}/${randomUUID()}.${ext}`;
    await savePhoto(path, bytes, contentType);
    result.push({ path, contentType, bytes: bytes.length });
  }
  return result;
}

export async function saveBoosterAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const user = await getCurrentUser();
  if (!user) return { status: "failed", code: "sign-in" };
  const id = text(formData, "id");
  let targetId: string;
  try {
    const files = formData.getAll("photos").filter((f): f is File => f instanceof File);
    if (files.length > MAX_PHOTOS) return { status: "failed", code: "too-many-photos" };
    const db = getDb();
    const existing = id ? await getBooster(db, id) : null;
    if (id && (!existing || existing.ownerId !== user.profileId)) {
      return { status: "failed", code: "not-found" };
    }
    const entryId = existing?.entryId ?? text(formData, "entryId");
    const photos = await storePhotos(files, entryId || "unknown");
    if (photos === "bad-photo") return { status: "failed", code: "bad-photo" };
    const input = {
      entryId,
      setId: text(formData, "setId"),
      packCount: Number(text(formData, "packCount")),
      cards: parseCards(text(formData, "cards")),
      photos,
      reasonType: text(formData, "reasonType") || null,
      reasonNote: text(formData, "reasonNote") || null,
      actorId: user.profileId,
    };
    if (existing) {
      await updateBooster(db, { ...input, id: existing.id });
      targetId = existing.id;
    } else {
      targetId = await createBooster(db, input);
    }
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/cards", "layout");
  redirect(`/cards/boosters/${targetId}?sent=1`);
}

export async function withdrawBoosterAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const user = await getCurrentUser();
  if (!user) return { status: "failed", code: "sign-in" };
  const id = text(formData, "id");
  try {
    await withdrawBooster(getDb(), { id, actorId: user.profileId });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/cards", "layout");
  redirect(`/cards/boosters/${id}?done=withdrawn`);
}

async function asWitness(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return null;
  const booster = await getBooster(getDb(), text(formData, "id"));
  if (!booster) throw new BoosterError("not-found");
  const isShopAdmin = await isAllowed("boosters.witness", { shopId: booster.shopId });
  const isApprover = await isAllowed("boosters.approve", { shopId: booster.shopId });
  return { user, booster, isShopAdmin, isApprover };
}

export async function confirmBoosterAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const id = text(formData, "id");
  let done: string;
  try {
    const ctx = await asWitness(formData);
    if (!ctx) return { status: "failed", code: "sign-in" };
    const next = await confirmBooster(getDb(), {
      id: ctx.booster.id,
      actorId: ctx.user.profileId,
      isShopAdmin: ctx.isShopAdmin,
      isApprover: ctx.isApprover,
    });
    done = next === "approved" ? "confirmed" : "to-admin";
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${id}?done=${done}`);
}

export async function returnBoosterAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const id = text(formData, "id");
  try {
    const ctx = await asWitness(formData);
    if (!ctx) return { status: "failed", code: "sign-in" };
    await returnBooster(getDb(), {
      id: ctx.booster.id,
      actorId: ctx.user.profileId,
      isShopAdmin: ctx.isShopAdmin,
      note: text(formData, "note"),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${id}?done=returned`);
}

/** Admin sklepu (boosters.approve) zatwierdza booster ponad limit albo odsyła go z komentarzem. */
async function asApprover(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return null;
  const booster = await getBooster(getDb(), text(formData, "id"));
  if (!booster) throw new BoosterError("not-found");
  if (!(await isAllowed("boosters.approve", { shopId: booster.shopId }))) {
    throw new BoosterError("not-approver");
  }
  return { user, booster };
}

export async function approveBoosterAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const id = text(formData, "id");
  try {
    const ctx = await asApprover(formData);
    if (!ctx) return { status: "failed", code: "sign-in" };
    await approveBooster(getDb(), { id: ctx.booster.id, actorId: ctx.user.profileId });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${id}?done=approved`);
}

export async function adminReturnBoosterAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  const id = text(formData, "id");
  try {
    const ctx = await asApprover(formData);
    if (!ctx) return { status: "failed", code: "sign-in" };
    await adminReturnBooster(getDb(), {
      id: ctx.booster.id,
      actorId: ctx.user.profileId,
      note: text(formData, "note"),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${id}?done=returned`);
}

/**
 * Admin (boosters.enter w sklepie: admin główny, organizator) wpisuje booster za gracza:
 * zaległy albo gracza bez konta. Od razu w kolekcji, bez świadka.
 */
export async function addBoosterByAdminAction(
  _state: BoosterActionState,
  formData: FormData,
): Promise<BoosterActionState> {
  let targetId: string;
  try {
    const entryId = text(formData, "entryId");
    const target = await adminEntryTarget(getDb(), entryId);
    if (!target) return { status: "failed", code: "no-season" };
    const user = await requirePermission("boosters.enter", { shopId: target.shopId });
    if (target.profileId === user.profileId) return { status: "failed", code: "own-booster" };
    const files = formData.getAll("photos").filter((f): f is File => f instanceof File);
    if (files.length > MAX_PHOTOS) return { status: "failed", code: "too-many-photos" };
    if (files.length === 0) return { status: "failed", code: "photo-required" };
    const photos = await storePhotos(files, entryId);
    if (photos === "bad-photo") return { status: "failed", code: "bad-photo" };
    targetId = await createBoosterByAdmin(getDb(), {
      entryId,
      setId: text(formData, "setId"),
      packCount: Number(text(formData, "packCount")),
      cards: parseCards(text(formData, "cards")),
      photos,
      openedOn: text(formData, "openedOn"),
      adminNote: text(formData, "adminNote"),
      actorId: user.profileId,
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/", "layout");
  redirect(`/cards/boosters/${targetId}?done=added`);
}
