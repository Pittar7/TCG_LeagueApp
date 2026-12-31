// Połączenie z Supabase Auth na serwerze (logowanie e-mailem i hasłem, specyfikacja 12.31).
// Sesja jest w ciasteczkach HttpOnly ustawianych przez serwer; przeglądarka nie rozmawia
// z Supabase bezpośrednio. Bez SUPABASE_URL i SUPABASE_PUBLISHABLE_KEY logowanie jest wyłączone
// (lokalnie zostaje wtedy przełącznik kont testowych).

import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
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
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

/** Klient Supabase Auth dla bieżącego żądania (czyta i zapisuje ciasteczka sesji). */
export async function authClient() {
  const config = authConfig();
  if (!config) return null;
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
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

/** Zalogowany użytkownik Supabase (sprawdzony przez serwer Supabase) albo null. */
export async function authUser(): Promise<{ id: string; email: string | null } | null> {
  const client = await authClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}
