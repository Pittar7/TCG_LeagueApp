"use server";

// Rejestracja, logowanie i wylogowanie (Supabase Auth, e-mail i hasło; specyfikacja 12.61).
// Profil aplikacji (nick, akceptacja regulaminu) zakładamy w naszej bazie zaraz po koncie Supabase.

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { APP_TERMS_VERSION } from "@/config/legal";
import { getDb } from "@/db";
import { AccountError, createAccountProfile, nicknameTaken } from "@/server/accounts/service";
import { cleanEmail, passwordOk, safeNext } from "@/server/accounts/rules";
import { TEST_ACCOUNT_COOKIE, profileForAuthUser } from "@/server/auth/current-user";
import { authClient } from "@/server/auth/supabase";
import { cleanNickname } from "@/server/players/rules";

import type { AdminFormState } from "@/components/AdminForm/AdminForm";

// Ten sam kształt co formularze Panelu, żeby używać wspólnego AdminForm.
export type AuthFormState = AdminFormState;

const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

/** Po zalogowaniu prawdziwym kontem przełącznik testowy przestaje działać (tylko tryb deweloperski). */
async function clearTestAccount() {
  (await cookies()).delete(TEST_ACCOUNT_COOKIE);
}

function supabaseError(error: { code?: string; status?: number; message?: string }): string {
  if (error.code === "user_already_exists" || error.code === "email_exists") return "email-taken";
  if (error.code === "weak_password") return "password-weak";
  if (error.code === "invalid_credentials") return "invalid-credentials";
  if (error.code === "email_not_confirmed") return "email-not-confirmed";
  if (error.status === 429 || error.code === "over_request_rate_limit") return "rate-limit";
  // Supabase odrzuca np. adresy w domenach testowych (example.com) i nieistniejących
  if (error.code === "email_address_invalid") return "email-rejected";
  if (error.code === "signup_disabled" || error.code === "email_provider_disabled") {
    return "auth-provider-off";
  }
  // Nieznany błąd: zapis w terminalu serwera (bez hasła i e-maila), żeby dało się go zdiagnozować
  console.error(
    "[auth] Supabase error:",
    error.code ?? "-",
    error.status ?? "-",
    error.message ?? "-",
  );
  return "auth-unexpected";
}

export async function registerAction(
  _s: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const nickname = cleanNickname(text(formData, "nickname"));
  const email = cleanEmail(text(formData, "email"));
  const password = text(formData, "password");
  if (!nickname) return { status: "failed", code: "nickname-length" };
  if (!email) return { status: "failed", code: "email-invalid" };
  if (!passwordOk(password)) return { status: "failed", code: "password-length" };
  if (text(formData, "terms") !== "on") return { status: "failed", code: "terms-required" };
  const client = await authClient();
  if (!client) return { status: "failed", code: "auth-disabled" };
  const db = getDb();
  // Nick sprawdzamy przed założeniem konta, żeby nie zostawiać kont bez profilu
  if (await nicknameTaken(db, nickname)) return { status: "failed", code: "nickname-taken" };

  const { data, error } = await client.auth.signUp({ email, password });
  if (error) return { status: "failed", code: supabaseError(error) };
  if (!data.user) return { status: "failed", code: "auth-unexpected" };
  // Supabase bez sesji = włączone potwierdzanie e-maila (w projekcie testowym ma być wyłączone)
  if (!data.session) return { status: "failed", code: "email-confirmation-on" };

  try {
    await createAccountProfile(db, {
      authUserId: data.user.id,
      nickname,
      termsVersion: APP_TERMS_VERSION,
    });
  } catch (profileError) {
    if (profileError instanceof AccountError) {
      // Konto Supabase zostaje; po zalogowaniu Konto poprosi o nick jeszcze raz
      await client.auth.signOut({ scope: "local" });
      return { status: "failed", code: profileError.code };
    }
    throw profileError;
  }
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect(safeNext(text(formData, "next")));
}

export async function loginAction(_s: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = cleanEmail(text(formData, "email"));
  const password = text(formData, "password");
  if (!email || !password) return { status: "failed", code: "invalid-credentials" };
  const client = await authClient();
  if (!client) return { status: "failed", code: "auth-disabled" };
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { status: "failed", code: supabaseError(error) };
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect(safeNext(text(formData, "next")));
}

export async function logoutAction(): Promise<void> {
  const client = await authClient();
  if (client) await client.auth.signOut({ scope: "local" });
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect("/");
}

/** Konto Supabase bez profilu (np. zajęty nick przy rejestracji): wybór nicku i akceptacja regulaminu. */
export async function completeProfileAction(
  _s: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const client = await authClient();
  if (!client) return { status: "failed", code: "auth-disabled" };
  const { data } = await client.auth.getUser();
  if (!data.user) return { status: "failed", code: "invalid-credentials" };
  if (text(formData, "terms") !== "on") return { status: "failed", code: "terms-required" };
  const db = getDb();
  if (await profileForAuthUser(data.user.id)) redirect("/account");
  try {
    await createAccountProfile(db, {
      authUserId: data.user.id,
      nickname: text(formData, "nickname"),
      termsVersion: APP_TERMS_VERSION,
    });
  } catch (error) {
    if (error instanceof AccountError) return { status: "failed", code: error.code };
    throw error;
  }
  revalidatePath("/", "layout");
  redirect("/account");
}
