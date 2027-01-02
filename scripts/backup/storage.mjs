// Wspólne funkcje kopii zdjęć boosterów z Supabase Storage (specyfikacja 12.69).
// Używane w GitHub Actions (kopia) i lokalnie (odtworzenie). Bez zależności, tylko Node.js 22+.

export function storageConfig() {
  const url = process.env.SUPABASE_URL?.trim()
    .replace(/\/+$/, "")
    .replace(/\/(rest|auth|storage)\/v1$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  const bucket = process.env.SUPABASE_PHOTO_BUCKET?.trim() || "booster-photos";
  if (!url || !key) {
    throw new Error("Brak SUPABASE_URL albo SUPABASE_SECRET_KEY w zmiennych środowiskowych.");
  }
  return { url, key, bucket };
}

// Nowe klucze (sb_secret_…) tylko w apikey, stare (JWT) także w Authorization
export const storageHeaders = ({ key }) =>
  key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

/** Wszystkie pliki w buckecie (ścieżki względne), z podfolderami. */
export async function listAll(config, prefix = "") {
  const files = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(`${config.url}/storage/v1/object/list/${config.bucket}`, {
      method: "POST",
      headers: { ...storageHeaders(config), "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix,
        limit: pageSize,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!response.ok) throw new Error(`Lista plików nie udała się (${response.status}).`);
    const items = await response.json();
    for (const item of items) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      // Folder nie ma identyfikatora: wchodzimy głębiej
      if (item.id === null) files.push(...(await listAll(config, path)));
      else files.push(path);
    }
    if (items.length < pageSize) break;
  }
  return files;
}
