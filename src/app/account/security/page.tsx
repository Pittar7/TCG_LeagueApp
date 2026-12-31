import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { Button } from "@/components/Button/Button";
import { getAuthAccount, getCurrentUser } from "@/server/auth/current-user";
import { authConfig } from "@/server/auth/supabase";
import { SignInHint } from "../SignInHint";
import { changePasswordAction, logoutEverywhereAction } from "../settings-actions";
import styles from "../account.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountNav");
  return { title: t("security") };
}

/**
 * Konto → Bezpieczeństwo (12.18): zmiana hasła i wylogowanie ze wszystkich urządzeń.
 * Telefon: kafelki jeden pod drugim. Komputer (od 64rem): obok siebie.
 */
export default function AccountSecurityPage({ searchParams }: PageProps<"/account/security">) {
  return (
    <Suspense>
      <Security searchParams={searchParams} />
    </Suspense>
  );
}

async function Security({
  searchParams,
}: {
  searchParams: PageProps<"/account/security">["searchParams"];
}) {
  const changed = (await searchParams).password === "changed";
  const t = await getTranslations("AccountSecurity");
  const [user, account] = await Promise.all([getCurrentUser(), getAuthAccount()]);
  if (!user) return <SignInHint />;
  if (!account || !authConfig()) {
    return (
      <section className={`${styles.section} ${styles.page}`}>
        <p>{t("testAccount")}</p>
      </section>
    );
  }

  return (
    <div className={styles.wide}>
      <section className={styles.section} aria-labelledby="password-title">
        <h2 id="password-title">{t("passwordTitle")}</h2>
        {changed && (
          <p role="status" className={styles.success}>
            {t("done")}
          </p>
        )}
        <AdminForm
          action={changePasswordAction}
          messages="AccountSecurity"
          submit={t("passwordSave")}
          resetOnDone
        >
          {/* Ukryte pole z e-mailem pomaga menedżerom haseł zapisać nowe hasło do właściwego konta */}
          <input
            type="email"
            name="username"
            autoComplete="username"
            defaultValue={account.email ?? ""}
            hidden
            readOnly
          />
          <label className={f.field}>
            <span>{t("currentPassword")}</span>
            <input
              type="password"
              name="currentPassword"
              required
              autoComplete="current-password"
              className={f.input}
            />
          </label>
          <label className={f.field}>
            <span>{t("newPassword")}</span>
            <input
              type="password"
              name="newPassword"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              className={f.input}
            />
            <span className={f.hint}>{t("passwordHint")}</span>
          </label>
          <label className={f.field}>
            <span>{t("repeatPassword")}</span>
            <input
              type="password"
              name="repeatPassword"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              className={f.input}
            />
          </label>
        </AdminForm>
      </section>
      <section className={styles.section} aria-labelledby="sessions-title">
        <h2 id="sessions-title">{t("sessionsTitle")}</h2>
        <p className={styles.muted}>{t("sessionsLead")}</p>
        <form action={logoutEverywhereAction}>
          <Button type="submit" variant="danger" size="sm">
            {t("logoutEverywhere")}
          </Button>
        </form>
      </section>
    </div>
  );
}
