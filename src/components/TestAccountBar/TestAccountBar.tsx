import { getTranslations } from "next-intl/server";
import { getCurrentUser, listTestAccounts, testAccountsEnabled } from "@/server/auth/current-user";
import { TestAccountSelect } from "./TestAccountSelect";
import styles from "./TestAccountBar.module.css";

/**
 * Pasek „Tryb testowy” nad nagłówkiem: wybór konta testowego.
 * Tylko w trybie deweloperskim. W buildzie produkcyjnym nic nie wyświetla.
 * Czyta ciasteczka, więc musi być w Suspense.
 */
export async function TestAccountBar() {
  if (!testAccountsEnabled()) return null;
  const t = await getTranslations("TestAccounts");
  const [accounts, user] = await Promise.all([listTestAccounts(), getCurrentUser()]);

  return (
    <div className={styles.bar}>
      <div className={styles.inner}>
        <span className={styles.label}>{t("mode")}</span>
        {accounts.length === 0 ? (
          <span>{t("noAccounts")}</span>
        ) : (
          <TestAccountSelect
            current={user?.profileId ?? ""}
            options={accounts.map((a) => ({
              value: a.id,
              label:
                a.roles.length > 0
                  ? `${a.nickname} · ${a.roles.map((r) => t(`roles.${r}`)).join(", ")}`
                  : a.nickname,
            }))}
          />
        )}
      </div>
    </div>
  );
}
