"use server";

// Ustawienia sklepu: regulamin. Uprawnienie shop.manage (admin główny, organizator sklepu).

import { revalidatePath } from "next/cache";

import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { saveShopTerms } from "@/server/entries/service";

export type ShopActionState =
  null | { status: "saved" } | { status: "failed"; code: "access-denied" | "unexpected" };

export async function saveShopTermsAction(
  _state: ShopActionState,
  formData: FormData,
): Promise<ShopActionState> {
  try {
    const shopId = String(formData.get("shopId") ?? "");
    const user = await requirePermission("shop.manage", { shopId });
    await saveShopTerms(getDb(), {
      shopId,
      termsMd: String(formData.get("termsMd") ?? ""),
      actorId: user.profileId,
    });
    revalidatePath("/admin/shop");
    revalidatePath("/leagues", "layout");
    return { status: "saved" };
  } catch (error) {
    if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
    console.error(error);
    return { status: "failed", code: "unexpected" };
  }
}
