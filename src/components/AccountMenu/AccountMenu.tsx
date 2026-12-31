import { getTranslations } from "next-intl/server";
import { inArray } from "drizzle-orm";
import { MAX_DEVICE_ACCOUNTS } from "@/config/account-slots";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { getAuthAccount, getCurrentUser } from "@/server/auth/current-user";
import { activeSlot, authConfig, readDeviceAccounts } from "@/server/auth/supabase";
import { AccountMenuView, type MenuAccount } from "./AccountMenuView";

/**
 * Przełącznik kont w nagłówku (12.63). Musi być w Suspense (czyta ciasteczka).
 * Lista innych kont pochodzi z ciasteczka urządzenia i służy tylko do wyświetlenia:
 * przełączenie sprawdza sesję u Supabase.
 */
export async function AccountMenu() {
  const t = await getTranslations("AccountMenu");
  const [user, account, list, active] = await Promise.all([
    getCurrentUser(),
    getAuthAccount(),
    readDeviceAccounts(),
    activeSlot(),
  ]);
  const others = list.filter((a) => a.slot !== active && a.profileId !== user?.profileId);
  const names =
    others.length > 0
      ? await getDb()
          .select({ id: profiles.id, nickname: profiles.nickname })
          .from(profiles)
          .where(
            inArray(
              profiles.id,
              others.map((a) => a.profileId),
            ),
          )
      : [];
  const otherAccounts: MenuAccount[] = others
    .map((a) => ({ slot: a.slot, nickname: names.find((n) => n.id === a.profileId)?.nickname }))
    .filter((a): a is MenuAccount => Boolean(a.nickname));

  const signedIn = Boolean(user && account && !user.isTestAccount);
  return (
    <AccountMenuView
      current={
        user
          ? {
              nickname: user.nickname,
              detail: user.isTestAccount ? t("testAccount") : (account?.email ?? ""),
            }
          : null
      }
      others={otherAccounts}
      canAdd={signedIn && authConfig() !== null && list.length < MAX_DEVICE_ACCOUNTS}
      canLogout={signedIn}
      canLogoutDevice={signedIn && otherAccounts.length > 0}
    />
  );
}
