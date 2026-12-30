"use server";

// Role w Panelu. Uprawnienie roles.manage (tylko admin główny).

import { revalidatePath } from "next/cache";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import { AdminAccessError, requirePermission } from "@/server/admin-access";
import { RoleError, grantRole, revokeRole } from "@/server/roles/service";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function fail(error: unknown): AdminFormState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof RoleError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

export async function grantRoleAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await requirePermission("roles.manage");
    await grantRole(getDb(), {
      nickname: text(formData, "nickname"),
      role: text(formData, "role"),
      shopId: text(formData, "shopId"),
      gameId: text(formData, "gameId"),
      validFrom: text(formData, "validFrom"),
      validTo: text(formData, "validTo"),
      actorId: user.profileId,
    });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}

export async function revokeRoleAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  try {
    const user = await requirePermission("roles.manage");
    await revokeRole(getDb(), { id: text(formData, "id"), actorId: user.profileId });
    revalidatePath("/", "layout");
    return { status: "done" };
  } catch (error) {
    return fail(error);
  }
}
