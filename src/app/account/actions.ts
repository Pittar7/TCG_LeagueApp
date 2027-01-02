"use server";

// Rejestracja, logowanie i wylogowanie (Supabase Auth, e-mail i hasło; specyfikacja 12.61)
// oraz przełącznik kont na urządzeniu (12.63). Profil aplikacji (nick, akceptacja regulaminu)
// zakładamy w naszej bazie zaraz po koncie Supabase.

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { APP_TERMS_VERSION } from "@/config/legal";
import { getDb } from "@/db";
import { attemptKey } from "@/server/accounts/attempt-key";
import { ClaimError, claimProfile, findClaimable } from "@/server/accounts/claim";
import { AccountError, createAccountProfile, nicknameTaken } from "@/server/accounts/service";
import { cleanEmail, passwordOk, safeNext } from "@/server/accounts/rules";
import { TEST_ACCOUNT_COOKIE, profileForAuthUser } from "@/server/auth/current-user";
import type { DeviceAccount } from "@/config/account-slots";
import {
  forgetSlot,
  rememberAccount,
  signOutSlot,
  slotForNewAccount,
  slotProfile,
  verifiedDeviceAccounts,
} from "@/server/auth/device";
import { activeSlot, authClient, readDeviceAccounts, writeDevice } from "@/server/auth/supabase";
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

type Placement =
  { ok: true; slot: number; add: boolean; device: DeviceAccount[] } | { ok: false; code: string };

/**
 * Gdzie zapisać sesję. Zwykłe logowanie: aktywne miejsce. „Dodaj konto” (add=1): wolne miejsce,
 * po zaznaczeniu zgody na powiązanie kont i tylko gdy na urządzeniu jest już zalogowane konto.
 */
async function placement(formData: FormData): Promise<Placement> {
  if (text(formData, "add") !== "1") {
    return { ok: true, slot: await activeSlot(), add: false, device: [] };
  }
  const device = await verifiedDeviceAccounts();
  if (device.length === 0) return { ok: true, slot: await activeSlot(), add: false, device: [] };
  if (text(formData, "link") !== "on") return { ok: false, code: "link-required" };
  const slot = await slotForNewAccount(device);
  if (slot === null) return { ok: false, code: "device-full" };
  return { ok: true, slot, add: true, device };
}

/** Po zalogowaniu: zapamiętanie konta na urządzeniu (przy „Dodaj konto” z powiązaniem). */
async function afterSignIn(place: Extract<Placement, { ok: true }>, profileId: string) {
  const existing = place.device.find((a) => a.profileId === profileId);
  if (place.add && existing) {
    // To konto już jest na urządzeniu: zamiast drugiej sesji przełączamy na istniejącą
    await signOutSlot(place.slot);
    await writeDevice(await readDeviceAccounts(), existing.slot);
    return;
  }
  await rememberAccount(place.slot, profileId, place.add ? { linkWith: place.device } : {});
}

export async function registerAction(
  _s: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  // Z kodem od organizatora konto przejmuje przygotowany profil (12.64), więc nicku nie podaje
  const claim = text(formData, "claimCode").trim();
  const nickname = claim ? "" : (cleanNickname(text(formData, "nickname")) ?? "");
  const email = cleanEmail(text(formData, "email"));
  const password = text(formData, "password");
  if (!claim && !nickname) return { status: "failed", code: "nickname-length" };
  if (!email) return { status: "failed", code: "email-invalid" };
  if (!passwordOk(password)) return { status: "failed", code: "password-length" };
  if (password !== text(formData, "passwordRepeat")) {
    return { status: "failed", code: "password-mismatch" };
  }
  if (text(formData, "terms") !== "on") return { status: "failed", code: "terms-required" };
  if (claim) {
    // Kod sprawdzamy przed założeniem konta, żeby nie zostawiać kont bez profilu
    try {
      await findClaimable(getDb(), claim, await attemptKey());
    } catch (error) {
      if (error instanceof ClaimError) return { status: "failed", code: error.code };
      throw error;
    }
  }
  const place = await placement(formData);
  if (!place.ok) return { status: "failed", code: place.code };
  const client = await authClient(place.slot);
  if (!client) return { status: "failed", code: "auth-disabled" };
  const db = getDb();
  // Nick sprawdzamy przed założeniem konta, żeby nie zostawiać kont bez profilu
  if (!claim && (await nicknameTaken(db, nickname))) {
    return { status: "failed", code: "nickname-taken" };
  }

  const { data, error } = await client.auth.signUp({ email, password });
  if (error) return { status: "failed", code: supabaseError(error) };
  if (!data.user) return { status: "failed", code: "auth-unexpected" };
  // Supabase bez sesji = włączone potwierdzanie e-maila (w projekcie testowym ma być wyłączone)
  if (!data.session) return { status: "failed", code: "email-confirmation-on" };

  let profileId: string;
  try {
    profileId = claim
      ? await claimProfile(db, {
          code: claim,
          authUserId: data.user.id,
          termsVersion: APP_TERMS_VERSION,
        })
      : await createAccountProfile(db, {
          authUserId: data.user.id,
          nickname,
          termsVersion: APP_TERMS_VERSION,
        });
  } catch (profileError) {
    if (profileError instanceof AccountError || profileError instanceof ClaimError) {
      // Konto Supabase zostaje; po zalogowaniu Konto poprosi o nick jeszcze raz
      await client.auth.signOut({ scope: "local" });
      return { status: "failed", code: profileError.code };
    }
    throw profileError;
  }
  await afterSignIn(place, profileId);
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect(safeNext(text(formData, "next")));
}

export async function loginAction(_s: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = cleanEmail(text(formData, "email"));
  const password = text(formData, "password");
  if (!email || !password) return { status: "failed", code: "invalid-credentials" };
  const place = await placement(formData);
  if (!place.ok) return { status: "failed", code: place.code };
  const client = await authClient(place.slot);
  if (!client) return { status: "failed", code: "auth-disabled" };
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { status: "failed", code: supabaseError(error) };
  const profileId = await profileForAuthUser(data.user.id);
  if (profileId) {
    await afterSignIn(place, profileId);
  } else {
    // Konto bez profilu: aktywne, Konto poprosi o nick (powiązanie dopiero przy kolejnym dodaniu)
    await writeDevice(await readDeviceAccounts(), place.slot);
  }
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect(safeNext(text(formData, "next")));
}

/** Wyloguj to konto: zostają pozostałe konta z urządzenia, aktywne staje się kolejne. */
export async function logoutAction(): Promise<void> {
  const slot = await activeSlot();
  await signOutSlot(slot);
  await forgetSlot(slot);
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect("/");
}

/** Wyloguj wszystkie konta na tym urządzeniu. Inne urządzenia zostają zalogowane. */
export async function logoutDeviceAction(): Promise<void> {
  const slots = new Set([await activeSlot(), ...(await readDeviceAccounts()).map((a) => a.slot)]);
  for (const slot of slots) await signOutSlot(slot);
  await writeDevice([], null);
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect("/");
}

/**
 * Przełączenie na inne konto z urządzenia, bez hasła. Sesja jest sprawdzana u Supabase;
 * wygasła znika z listy, a użytkownik dostaje stronę logowania z informacją.
 */
export async function switchAccountAction(formData: FormData): Promise<void> {
  const slot = Number(text(formData, "slot"));
  const entry = (await readDeviceAccounts()).find((a) => a.slot === slot);
  const back = safeNext(text(formData, "next"));
  if (!entry) redirect(back);
  const profileId = await slotProfile(entry.slot);
  if (profileId !== entry.profileId) {
    await signOutSlot(entry.slot);
    const rest = (await readDeviceAccounts()).filter((a) => a.slot !== entry.slot);
    await writeDevice(rest, await activeSlot());
    redirect("/login?expired=1&add=1");
  }
  await writeDevice(await readDeviceAccounts(), entry.slot);
  await clearTestAccount();
  revalidatePath("/", "layout");
  redirect(back);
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
