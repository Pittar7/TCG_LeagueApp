import "server-only";

import { MAX_DEVICE_ACCOUNTS } from "@/config/account-slots";
import { getAuthAccount, getCurrentUser } from "@/server/auth/current-user";
import { activeSlot, readDeviceAccounts } from "@/server/auth/supabase";

export type AuthMode =
  { kind: "normal" } | { kind: "add" } | { kind: "full" } | { kind: "signed-in"; nickname: string };

/**
 * Co pokazać na stronie logowania i rejestracji (12.63): zwykły formularz, dodawanie kolejnego
 * konta (add=1), komplet kont na urządzeniu albo informację, że ktoś jest już zalogowany.
 */
export async function authMode(add: boolean): Promise<AuthMode> {
  const [user, account] = await Promise.all([getCurrentUser(), getAuthAccount()]);
  if (!user || !account || user.isTestAccount) return { kind: "normal" };
  if (!add) return { kind: "signed-in", nickname: user.nickname };
  const list = await readDeviceAccounts();
  const active = await activeSlot();
  const count = list.length + (list.some((a) => a.slot === active) ? 0 : 1);
  return count >= MAX_DEVICE_ACCOUNTS ? { kind: "full" } : { kind: "add" };
}
