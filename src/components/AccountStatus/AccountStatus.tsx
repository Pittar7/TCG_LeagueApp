import { getFormatter, getTranslations } from "next-intl/server";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { activeGrants, warsawToday } from "@/server/auth/permissions";
import styles from "./AccountStatus.module.css";

/** Kim jesteś i jakie masz role (konto, konto testowe w trybie deweloperskim albo gość). Musi być w Suspense. */
export async function AccountStatus() {
  const t = await getTranslations("AccountStatus");
  const roles = await getTranslations("TestAccounts.roles");
  const format = await getFormatter();
  const user = await getCurrentUser();

  if (!user) {
    return (
      <section className={styles.box} aria-labelledby="account-status">
        <h2 id="account-status" className={styles.title}>
          {t("guestTitle")}
        </h2>
        <p>{testAccountsEnabled() ? t("guestTest") : t("guestSignIn")}</p>
      </section>
    );
  }

  const grants = activeGrants(user, warsawToday());
  return (
    <section className={styles.box} aria-labelledby="account-status">
      <h2 id="account-status" className={styles.title}>
        {user.nickname}
      </h2>
      {user.isTestAccount && <p className={styles.muted}>{t("testAccount")}</p>}
      {grants.length === 0 ? (
        <p>{t("noRoles")}</p>
      ) : (
        <ul className={styles.roles}>
          {grants.map((g, i) => (
            <li key={i}>
              {roles(g.role)}
              {g.validTo &&
                ` · ${t("until", { date: format.dateTime(new Date(`${g.validTo}T12:00:00`), { dateStyle: "medium" }) })}`}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
