// Kilka kont na jednym urządzeniu (przełącznik kont, specyfikacja 12.51, 12.63).
// Każde konto ma własną sesję Supabase w osobnych ciasteczkach HttpOnly („miejsce”, slot).
// Miejsce 0 używa domyślnej nazwy Supabase, więc wcześniejsze sesje działają dalej.
// Wspólne dla serwera i proxy, bez importów serwerowych.

export const MAX_DEVICE_ACCOUNTS = 5;

/** Które miejsce jest aktywne (numer 0–4). */
export const ACTIVE_SLOT_COOKIE = "active_account";
/** Lista kont na urządzeniu do wyświetlenia w menu (nie służy do uprawnień). */
export const DEVICE_ACCOUNTS_COOKIE = "device_accounts";

export const SLOTS: readonly number[] = Array.from({ length: MAX_DEVICE_ACCOUNTS }, (_, i) => i);

export function parseSlot(value: string | undefined | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < MAX_DEVICE_ACCOUNTS ? n : 0;
}

/** Domyślna nazwa sesji Supabase: sb-<pierwsza część adresu projektu>-auth-token. */
export function defaultStorageKey(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
}

/** Nazwa ciasteczek sesji dla miejsca. */
export function slotStorageKey(supabaseUrl: string, slot: number): string {
  return slot === 0 ? defaultStorageKey(supabaseUrl) : `sb-account-${slot}`;
}

/** Czy wśród ciasteczek jest sesja z tego miejsca (Supabase dzieli długie sesje na części .0, .1…). */
export function hasSlotCookies(names: string[], storageKey: string): boolean {
  return names.some((n) => n === storageKey || n.startsWith(`${storageKey}.`));
}

export type DeviceAccount = { slot: number; profileId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lista kont z ciasteczka. Błędne wpisy i powtórzenia (miejsce albo profil) są pomijane. */
export function parseDeviceAccounts(raw: string | undefined | null): DeviceAccount[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const result: DeviceAccount[] = [];
  for (const item of data) {
    const slot = (item as { s?: unknown })?.s;
    const profileId = (item as { p?: unknown })?.p;
    if (
      typeof slot === "number" &&
      Number.isInteger(slot) &&
      slot >= 0 &&
      slot < MAX_DEVICE_ACCOUNTS &&
      typeof profileId === "string" &&
      UUID.test(profileId) &&
      !result.some((a) => a.slot === slot || a.profileId === profileId)
    ) {
      result.push({ slot, profileId });
    }
  }
  return result;
}

export const serializeDeviceAccounts = (list: DeviceAccount[]) =>
  JSON.stringify(list.map((a) => ({ s: a.slot, p: a.profileId })));

/** Pierwsze wolne miejsce albo null, gdy urządzenie ma już komplet kont. */
export function freeSlot(
  list: DeviceAccount[],
  occupied: (slot: number) => boolean,
): number | null {
  return SLOTS.find((s) => !list.some((a) => a.slot === s) && !occupied(s)) ?? null;
}
