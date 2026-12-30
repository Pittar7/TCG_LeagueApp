"use server";

// Sklepy w Panelu. Uprawnienie shops.create (tylko admin główny).

import { revalidatePath } from "next/cache";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { slugify } from "@/server/structure/rules";
import { StructureError, createShop, updateShop } from "@/server/structure/service";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof StructureError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

export async function createShopAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await requirePermission("shops.create");
    const name = text(formData, "name");
    await createShop(getDb(), {
      name,
      slug: text(formData, "slug").trim() || slugify(name),
      accentColor: text(formData, "useColor") === "on" ? text(formData, "accentColor") : "",
      actorId: user.profileId,
    });
    revalidatePath("/admin", "layout");
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function updateShopAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await requirePermission("shops.create");
    await updateShop(getDb(), {
      id: text(formData, "id"),
      name: text(formData, "name"),
      accentColor: text(formData, "useColor") === "on" ? text(formData, "accentColor") : "",
      actorId: user.profileId,
    });
    revalidatePath("/admin", "layout");
    revalidatePath("/leagues", "layout");
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}
