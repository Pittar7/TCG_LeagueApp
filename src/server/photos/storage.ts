// Jedyne miejsce, które zapisuje i czyta zdjęcia (specyfikacja 11.4).
// Sterownik zależy od .env.local:
// - SUPABASE_URL i SUPABASE_SECRET_KEY ustawione: prywatny bucket w Supabase Storage,
//   a przeglądarka dostaje link ważny kilka minut,
// - brak tych zmiennych: folder tmp/uploads na tym komputerze (tylko do testów lokalnych).
// Zdjęć się nie nadpisuje ani nie usuwa: każda ścieżka jest nowa (losowy UUID).

import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { supabaseUrl } from "@/config/supabase-url";

const LOCAL_ROOT = join(process.cwd(), "tmp", "uploads");
const SIGNED_URL_SECONDS = 300;

type SupabaseConfig = { url: string; key: string; bucket: string };

function supabaseConfig(): SupabaseConfig | null {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return { url, key, bucket: process.env.SUPABASE_PHOTO_BUCKET || "booster-photos" };
}

/** Nagłówki dla API Supabase: nowe klucze (sb_secret_…) tylko w apikey, stare (JWT) także w Authorization. */
function headers(config: SupabaseConfig): Record<string, string> {
  return config.key.startsWith("sb_")
    ? { apikey: config.key }
    : { apikey: config.key, Authorization: `Bearer ${config.key}` };
}

function safeLocalPath(path: string) {
  const full = normalize(join(LOCAL_ROOT, path));
  if (!full.startsWith(LOCAL_ROOT)) throw new Error("Nieprawidłowa ścieżka zdjęcia");
  return full;
}

export function photoStorageKind(): "supabase" | "local" {
  return supabaseConfig() ? "supabase" : "local";
}

/** Zapisuje zdjęcie pod nową ścieżką. Nie nadpisuje istniejących plików. */
export async function savePhoto(path: string, bytes: Uint8Array, contentType: string) {
  const config = supabaseConfig();
  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Brak SUPABASE_URL i SUPABASE_SECRET_KEY: zdjęcia nie mają gdzie się zapisać.",
      );
    }
    const full = safeLocalPath(path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, bytes, { flag: "wx" });
    return;
  }
  const response = await fetch(`${config.url}/storage/v1/object/${config.bucket}/${path}`, {
    method: "POST",
    headers: { ...headers(config), "Content-Type": contentType, "x-upsert": "false" },
    body: Buffer.from(bytes),
  });
  if (!response.ok) {
    throw new Error(`Supabase Storage: zapis zdjęcia nie udał się (${response.status}).`);
  }
}

/**
 * Jak pokazać zdjęcie: przy Supabase link ważny kilka minut, lokalnie zawartość pliku.
 * Dostęp sprawdza wywołujący (trasa zdjęcia).
 */
export async function readPhoto(
  path: string,
): Promise<{ kind: "redirect"; url: string } | { kind: "bytes"; bytes: Uint8Array }> {
  const config = supabaseConfig();
  if (!config) return { kind: "bytes", bytes: await readFile(safeLocalPath(path)) };
  const response = await fetch(`${config.url}/storage/v1/object/sign/${config.bucket}/${path}`, {
    method: "POST",
    headers: { ...headers(config), "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: SIGNED_URL_SECONDS }),
  });
  if (!response.ok) {
    throw new Error(`Supabase Storage: link do zdjęcia nie powstał (${response.status}).`);
  }
  const { signedURL } = (await response.json()) as { signedURL: string };
  return { kind: "redirect", url: `${config.url}/storage/v1${signedURL}` };
}
