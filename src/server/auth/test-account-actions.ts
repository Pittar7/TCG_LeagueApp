"use server";

// Przełącznik kont testowych: zapisuje wybrany profil w ciasteczku.
// Działa wyłącznie w trybie deweloperskim i wyłącznie dla profili testowych.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { loadUser, TEST_ACCOUNT_COOKIE, testAccountsEnabled } from "./current-user";

export async function switchTestAccountAction(formData: FormData): Promise<void> {
  if (!testAccountsEnabled())
    throw new Error("Przełącznik kont testowych działa tylko w trybie deweloperskim.");
  const store = await cookies();
  const profileId = formData.get("profileId");

  if (typeof profileId !== "string" || profileId === "") {
    store.delete(TEST_ACCOUNT_COOKIE);
  } else {
    const user = await loadUser(profileId);
    if (!user?.isTestAccount) throw new Error("To nie jest konto testowe.");
    store.set(TEST_ACCOUNT_COOKIE, profileId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  // Menu, Panel i przyciski admina zależą od konta: odświeżamy całą aplikację.
  revalidatePath("/", "layout");
}
