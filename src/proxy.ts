// Proxy (dawniej middleware): odświeża sesję Supabase przy każdym żądaniu strony,
// żeby ciasteczka z tokenem nie wygasały w trakcie korzystania z aplikacji.
// Odświeża tylko konto aktywne na urządzeniu; pozostałe konta z przełącznika odświeżają się
// przy przełączeniu (12.63).
// Bez konfiguracji Supabase nic nie robi.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ACTIVE_SLOT_COOKIE, parseSlot, slotStorageKey } from "@/config/account-slots";
import { supabaseUrl } from "@/config/supabase-url";

export async function proxy(request: NextRequest) {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    // Te same ustawienia co w src/server/auth/supabase.ts (proxy nie importuje kodu serwera)
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      name: slotStorageKey(url, parseSlot(request.cookies.get(ACTIVE_SLOT_COOKIE)?.value)),
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // Sprawdza token u Supabase i w razie potrzeby zapisuje odświeżony w ciasteczkach.
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Bez plików statycznych, obrazków i zdjęć boosterów
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|fonts/|icons/|sw\\.js|offline\\.html|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
