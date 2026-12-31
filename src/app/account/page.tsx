import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { AccountActions } from "@/components/AccountStatus/AccountActions";
import { AccountStatus } from "@/components/AccountStatus/AccountStatus";
import { getDb } from "@/db";
import { directLinks } from "@/server/accounts/links";
import { accountOverview } from "@/server/accounts/settings";
import { getCurrentUser } from "@/server/auth/current-user";
import { changeNicknameAction } from "./settings-actions";
import styles from "./account.module.css";
import { LockNote } from "./LockNote";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.account");
  return { title: t("title") };
}

/** Konto → Profil: kim jesteś, role, logowanie i zmiana nicku. */
export default function AccountPage() {
  return (
    <div className={styles.page}>
      <Suspense>
        <AccountStatus />
        <AccountActions />
        <NicknameSection />
        <LinkedSection />
      </Suspense>
    </div>
  );
}

async function NicknameSection() {
  const user = await getCurrentUser();
  if (!user) return null;
  const t = await getTranslations("AccountProfile");
  const overview = await accountOverview(getDb(), user.profileId);
  const locked = overview.nicknameLockedBy.length > 0;

  return (
    <section className={styles.section} aria-labelledby="nickname-title">
      <h2 id="nickname-title">{t("title")}</h2>
      {overview.nicknameChangeRequired && <p className={styles.lock}>{t("required")}</p>}
      <p className={styles.muted}>{t("rule")}</p>
      {locked ? (
        <LockNote entries={overview.nicknameLockedBy} message="AccountProfile.locked" />
      ) : (
        <AdminForm action={changeNicknameAction} messages="AccountProfile" submit={t("save")}>
          <label className={f.field}>
            <span>{t("nickname")}</span>
            <input
              name="nickname"
              defaultValue={overview.nickname}
              required
              minLength={2}
              maxLength={32}
              autoComplete="nickname"
              className={f.input}
            />
          </label>
        </AdminForm>
      )}
    </section>
  );
}

/** Konta powiązane (12.63): kto to ta sama osoba i co z tego wynika. */
async function LinkedSection() {
  const user = await getCurrentUser();
  if (!user) return null;
  const linked = await directLinks(getDb(), user.profileId);
  if (linked.length === 0) return null;
  const t = await getTranslations("AccountProfile");
  return (
    <section className={styles.section} aria-labelledby="linked-title">
      <h2 id="linked-title">{t("linkedTitle")}</h2>
      <ul>
        {linked.map((l) => (
          <li key={l.linkId} className={styles.current}>
            {l.nickname}
          </li>
        ))}
      </ul>
      <p className={styles.muted}>{t("linkedText")}</p>
    </section>
  );
}
