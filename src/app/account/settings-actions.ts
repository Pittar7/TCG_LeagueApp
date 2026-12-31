"use server";

// Konto: nick, Moje gry, wygląd, hasło i wylogowanie wszędzie (specyfikacja 12.62).
// Każda akcja zmienia wyłącznie konto zalogowanej osoby: profil bierzemy z sesji,
// nigdy z pola formularza.

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";
import { getDb } from "@/db";
import type { Appearance } from "@/lib/appearance";
import { passwordOk } from "@/server/accounts/rules";
import {
  SettingsError,
  changeOwnGameIds,
  changeOwnNickname,
  saveAppearance,
} from "@/server/accounts/settings";
import { TEST_ACCOUNT_COOKIE, getAuthAccount, getCurrentUser } from "@/server/auth/current-user";
import { forgetSlot } from "@/server/auth/device";
import { activeSlot, authClient } from "@/server/auth/supabase";

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

async function currentProfileId(): Promise<string | null> {
  return (await getCurrentUser())?.profileId ?? null;
}

function fail(error: unknown): AdminFormState {
  if (error instanceof SettingsError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

export async function changeNicknameAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const profileId = await currentProfileId();
  if (!profileId) return { status: "failed", code: "signed-out" };
  try {
    await changeOwnNickname(getDb(), profileId, text(formData, "nickname"));
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/", "layout");
  return { status: "done" };
}

export async function changeGameIdsAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const profileId = await currentProfileId();
  if (!profileId) return { status: "failed", code: "signed-out" };
  try {
    await changeOwnGameIds(getDb(), {
      profileId,
      gameId: text(formData, "gameId"),
      officialId: text(formData, "officialId"),
      officialNick: text(formData, "officialNick"),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/account", "layout");
  return { status: "done" };
}

/**
 * Zapis wyglądu przy koncie. Wołane z przeglądarki po każdej zmianie (Konto → Wygląd
 * i przełączniki w nagłówku). Gość nic nie zapisuje: jego ustawienia są tylko w przeglądarce.
 */
export async function saveAppearanceAction(appearance: Appearance): Promise<boolean> {
  const profileId = await currentProfileId();
  if (!profileId) return false;
  await saveAppearance(getDb(), profileId, appearance);
  return true;
}

function passwordError(error: { code?: string; status?: number; message?: string }): string {
  if (error.code === "same_password") return "password-same";
  if (error.code === "weak_password") return "password-weak";
  if (error.code === "reauthentication_needed") return "reauth-needed";
  if (error.status === 429 || error.code === "over_request_rate_limit") return "rate-limit";
  console.error(
    "[auth] Supabase error:",
    error.code ?? "-",
    error.status ?? "-",
    error.message ?? "-",
  );
  return "auth-unexpected";
}

/** Zmiana hasła: najpierw sprawdzamy obecne hasło, potem ustawiamy nowe. */
export async function changePasswordAction(
  _s: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const account = await getAuthAccount();
  const client = await authClient();
  if (!client) return { status: "failed", code: "auth-disabled" };
  if (!account?.email) return { status: "failed", code: "signed-out" };
  const current = text(formData, "currentPassword");
  const next = text(formData, "newPassword");
  if (!passwordOk(next)) return { status: "failed", code: "password-length" };
  if (next !== text(formData, "repeatPassword")) {
    return { status: "failed", code: "password-mismatch" };
  }

  const check = await client.auth.signInWithPassword({ email: account.email, password: current });
  if (check.error) {
    return {
      status: "failed",
      code:
        check.error.code === "invalid_credentials" ? "current-wrong" : passwordError(check.error),
    };
  }
  const { error } = await client.auth.updateUser({ password: next });
  if (error) return { status: "failed", code: passwordError(error) };
  // Supabase ustawia przy tym nowe ciasteczka sesji, a strona odświeża się od nowa i formularz
  // traci swój stan. Dlatego potwierdzenie idzie w adresie i pokazuje je sama strona.
  redirect("/account/security?password=changed");
}

/**
 * Wylogowanie ze wszystkich urządzeń: Supabase unieważnia wszystkie sesje aktywnego konta.
 * Inne konta z przełącznika na tym urządzeniu zostają; aktywne staje się kolejne.
 */
export async function logoutEverywhereAction(): Promise<void> {
  const slot = await activeSlot();
  const client = await authClient(slot);
  if (client) await client.auth.signOut({ scope: "global" });
  const next = await forgetSlot(slot);
  (await cookies()).delete(TEST_ACCOUNT_COOKIE);
  revalidatePath("/", "layout");
  redirect(next === null ? "/login" : "/account");
}
