// Połączenie z Supabase Auth na serwerze (logowanie e-mailem i hasłem, specyfikacja 12.31).
// Sesja jest w ciasteczkach HttpOnly ustawianych przez serwer; przeglądarka nie rozmawia
// z Supabase bezpośrednio. Bez SUPABASE_URL i SUPABASE_PUBLISHABLE_KEY logowanie jest wyłączone
// (lokalnie zostaje wtedy przełącznik kont testowych).

import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  ACTIVE_SLOT_COOKIE,
  DEVICE_ACCOUNTS_COOKIE,
  hasSlotCookies,
  parseDeviceAccounts,
  parseSlot,
  serializeDeviceAccounts,
  slotStorageKey,
  type DeviceAccount,
} from "@/config/account-slots";
import { supabaseUrl } from "@/config/supabase-url";

/**
 * Ciasteczka sesji (12.18): HttpOnly (skrypt na stronie ich nie odczyta), SameSite=Lax,
 * Secure w produkcji. Przeglądarka nie potrzebuje sesji: wszystko idzie przez serwer.
 */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export function authConfig(): { url: string; key: string } | null {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

/** Aktywne miejsce na tym urządzeniu (przełącznik kont, 12.63). */
export async function activeSlot(): Promise<number> {
  return parseSlot((await cookies()).get(ACTIVE_SLOT_COOKIE)?.value);
}

/**
 * Klient Supabase Auth dla bieżącego żądania (czyta i zapisuje ciasteczka sesji).
 * Bez numeru miejsca: konto aktywne na tym urządzeniu.
 */
export async function authClient(slot?: number) {
  const config = authConfig();
  if (!config) return null;
  const store = await cookies();
  const which = slot ?? parseSlot(store.get(ACTIVE_SLOT_COOKIE)?.value);
  return createServerClient(config.url, config.key, {
    cookieOptions: { ...SESSION_COOKIE_OPTIONS, name: slotStorageKey(config.url, which) },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Komponent serwera nie może ustawiać ciasteczek: odświeżeniem sesji zajmuje się proxy.
        }
      },
    },
  });
}

/** Czy w danym miejscu są ciasteczka jakiejś sesji (bez sprawdzania jej u Supabase). */
export async function slotOccupied(slot: number): Promise<boolean> {
  const config = authConfig();
  if (!config) return false;
  const names = (await cookies()).getAll().map((c) => c.name);
  return hasSlotCookies(names, slotStorageKey(config.url, slot));
}

/** Zalogowany użytkownik Supabase w danym miejscu (sprawdzony przez serwer Supabase) albo null. */
export async function authUser(
  slot?: number,
): Promise<{ id: string; email: string | null } | null> {
  const client = await authClient(slot);
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}

// --- Lista kont na urządzeniu (tylko do menu; uprawnienia zawsze z sesji) ---

export async function readDeviceAccounts(): Promise<DeviceAccount[]> {
  return parseDeviceAccounts((await cookies()).get(DEVICE_ACCOUNTS_COOKIE)?.value);
}

// Ciasteczka przełącznika żyją tyle, co sesja Supabase (rok), i są niedostępne dla skryptów.
const DEVICE_COOKIE_OPTIONS = { ...SESSION_COOKIE_OPTIONS, maxAge: 60 * 60 * 24 * 365 };

/** Zapisuje listę kont i aktywne miejsce (tylko w akcjach serwera). */
export async function writeDevice(list: DeviceAccount[], active: number | null) {
  const store = await cookies();
  if (list.length === 0) store.delete(DEVICE_ACCOUNTS_COOKIE);
  else store.set(DEVICE_ACCOUNTS_COOKIE, serializeDeviceAccounts(list), DEVICE_COOKIE_OPTIONS);
  if (active === null) store.delete(ACTIVE_SLOT_COOKIE);
  else store.set(ACTIVE_SLOT_COOKIE, String(active), DEVICE_COOKIE_OPTIONS);
}
