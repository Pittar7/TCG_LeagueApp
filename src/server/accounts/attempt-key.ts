import "server-only";

import { headers } from "next/headers";

/** Klucz do limitu prób wpisania kodu: adres IP z nagłówków serwera (Vercel, proxy). */
export async function attemptKey(): Promise<string> {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "unknown";
}
