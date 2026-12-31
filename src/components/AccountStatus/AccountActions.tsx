import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { completeProfileAction, logoutAction } from "@/app/account/actions";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import styles from "@/components/AuthCard/AuthCard.module.css";
import { Button } from "@/components/Button/Button";
import { getAuthAccount, getCurrentUser } from "@/server/auth/current-user";
import { authConfig } from "@/server/auth/supabase";

/**
 * Konto: zalogowany widzi e-mail i „Wyloguj”, gość linki do logowania i rejestracji,
 * a konto bez profilu (np. zajęty nick przy rejestracji) formularz dokończenia rejestracji.
 * Musi być w Suspense.
 */
export async function AccountActions() {
  const t = await getTranslations("Auth");
  const [user, account] = await Promise.all([getCurrentUser(), getAuthAccount()]);
  if (!authConfig()) return user ? null : <p className={styles.muted}>{t("authDisabled")}</p>;

  if (account && !user) {
    return (
      <div className={styles.card}>
        <h2>{t("completeTitle")}</h2>
        <p className={styles.muted}>{t("completeLead", { email: account.email ?? "" })}</p>
        <AdminForm action={completeProfileAction} messages="Auth" submit={t("completeSubmit")}>
          <label className={f.field}>
            <span>{t("nickname")}</span>
            <input name="nickname" required minLength={2} maxLength={32} className={f.input} />
          </label>
          <label className={styles.check}>
            <input type="checkbox" name="terms" required />
            <span>
              {t.rich("termsAccept", {
                terms: (chunks) => <Link href="/terms">{chunks}</Link>,
                privacy: (chunks) => <Link href="/privacy">{chunks}</Link>,
              })}
            </span>
          </label>
        </AdminForm>
        <form action={logoutAction} className={styles.logout}>
          <Button type="submit" variant="secondary" size="sm">
            {t("logout")}
          </Button>
        </form>
      </div>
    );
  }

  if (!user) {
    return (
      <p className={styles.links}>
        <Link href="/login">{t("loginLink")}</Link>
        <Link href="/register">{t("registerLink")}</Link>
      </p>
    );
  }

  if (user.isTestAccount) return null;
  return (
    <div className={styles.links}>
      {account?.email && (
        <span className={styles.muted}>{t("signedInAs", { email: account.email })}</span>
      )}
      <form action={logoutAction} className={styles.logout}>
        <Button type="submit" variant="secondary" size="sm">
          {t("logout")}
        </Button>
      </form>
    </div>
  );
}
