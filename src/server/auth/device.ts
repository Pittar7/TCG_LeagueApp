// Konta na tym urządzeniu (przełącznik kont jak w Google, specyfikacja 12.51, 12.63).
// Lista w ciasteczku służy tylko do menu. Wiązanie kont i przełączanie zawsze sprawdzają
// prawdziwe sesje Supabase w poszczególnych miejscach.

import "server-only";

import { MAX_DEVICE_ACCOUNTS, freeSlot, type DeviceAccount } from "@/config/account-slots";
import { getDb } from "@/db";
import { linkProfiles } from "@/server/accounts/links";
import { profileForAuthUser } from "./current-user";
import {
  activeSlot,
  authClient,
  authUser,
  readDeviceAccounts,
  slotOccupied,
  writeDevice,
} from "./supabase";

/** Profil zalogowany w danym miejscu (sprawdzony u Supabase) albo null. */
export async function slotProfile(slot: number): Promise<string | null> {
  const auth = await authUser(slot);
  return auth ? profileForAuthUser(auth.id) : null;
}

/**
 * Konta na urządzeniu z ważnymi sesjami: lista z ciasteczka plus aktywne konto (także sprzed
 * przełącznika, gdy listy jeszcze nie było). Wpisy z wygasłą albo podmienioną sesją odpadają.
 */
export async function verifiedDeviceAccounts(): Promise<DeviceAccount[]> {
  const list = await readDeviceAccounts();
  const active = await activeSlot();
  const candidates = list.some((a) => a.slot === active)
    ? list
    : [...list, { slot: active, profileId: "" }];
  const result: DeviceAccount[] = [];
  for (const entry of candidates) {
    const profileId = await slotProfile(entry.slot);
    if (profileId && (entry.profileId === "" || entry.profileId === profileId)) {
      if (!result.some((a) => a.profileId === profileId))
        result.push({ slot: entry.slot, profileId });
    }
  }
  return result;
}

/** Wolne miejsce na kolejne konto albo null, gdy urządzenie ma już komplet. */
export async function slotForNewAccount(current: DeviceAccount[]): Promise<number | null> {
  if (current.length >= MAX_DEVICE_ACCOUNTS) return null;
  const occupied = new Map<number, boolean>();
  for (let slot = 0; slot < MAX_DEVICE_ACCOUNTS; slot += 1) {
    occupied.set(slot, current.some((a) => a.slot === slot) ? true : await slotOccupied(slot));
  }
  return freeSlot(current, (slot) => occupied.get(slot) ?? false);
}

/**
 * Zapamiętuje konto w miejscu i robi je aktywnym. Przy „Dodaj konto” wiąże je
 * z pozostałymi kontami tego urządzenia (tylko z tymi, które mają ważną sesję).
 */
export async function rememberAccount(
  slot: number,
  profileId: string,
  options: { linkWith?: DeviceAccount[] } = {},
) {
  const list = (await readDeviceAccounts()).filter(
    (a) => a.slot !== slot && a.profileId !== profileId,
  );
  if (options.linkWith && options.linkWith.length > 0) {
    await linkProfiles(
      getDb(),
      profileId,
      options.linkWith.map((a) => a.profileId),
    );
  }
  // Konta zweryfikowane przy dodawaniu trafiają na listę, nawet jeśli listy wcześniej nie było
  for (const known of options.linkWith ?? []) {
    if (!list.some((a) => a.slot === known.slot || a.profileId === known.profileId)) {
      list.push(known);
    }
  }
  await writeDevice([...list, { slot, profileId }], slot);
}

/** Usuwa miejsce z listy i przełącza na kolejne konto. Zwraca nowe aktywne miejsce albo null. */
export async function forgetSlot(slot: number): Promise<number | null> {
  const rest = (await readDeviceAccounts()).filter((a) => a.slot !== slot);
  const next = rest[0]?.slot ?? null;
  await writeDevice(rest, next);
  return next;
}

/** Wylogowuje lokalnie sesję z miejsca (bez wpływu na inne urządzenia). */
export async function signOutSlot(slot: number) {
  const client = await authClient(slot);
  if (client) await client.auth.signOut({ scope: "local" });
}
