// Adres projektu Supabase z SUPABASE_URL, w jednej postaci dla logowania, proxy i zdjęć.
// Panel Supabase pokazuje adres także z dopiskiem /rest/v1, więc go obcinamy (specyfikacja 12.61).

const SERVICE_SUFFIX = /\/(rest|auth|storage)\/v1$/;

/** „https://abc.supabase.co/rest/v1/” → „https://abc.supabase.co”. Pusty albo brak → undefined. */
export function normalizeSupabaseUrl(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (!trimmed) return undefined;
  return trimmed.replace(SERVICE_SUFFIX, "");
}

export const supabaseUrl = () => normalizeSupabaseUrl(process.env.SUPABASE_URL);
