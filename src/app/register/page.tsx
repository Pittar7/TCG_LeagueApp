import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { registerAction } from "@/app/account/actions";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import styles from "@/components/AuthCard/AuthCard.module.css";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { authMode } from "@/components/AuthCard/auth-mode";
import { AuthModeNotice, LinkConsent } from "@/components/AuthCard/AuthModeNotice";
import { PASSWORD_MAX, PASSWORD_MIN, safeNext } from "@/server/accounts/rules";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("registerTitle") };
}

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const t = await getTranslations("Auth");
  return (
    <>
      <PageHeader title={t("registerTitle")} lead={t("registerLead")} />
      <Suspense>
        <RegisterForm params={searchParams} />
      </Suspense>
    </>
  );
}

async function RegisterForm({ params }: { params: PageProps<"/register">["searchParams"] }) {
  const t = await getTranslations("Auth");
  const p = await params;
  const back = safeNext(typeof p.next === "string" ? p.next : null);
  const mode = await authMode(p.add === "1");
  const notice = <AuthModeNotice mode={mode} back={back} expired={false} />;
  if (mode.kind === "signed-in" || mode.kind === "full") {
    return <div className={styles.card}>{notice}</div>;
  }
  return (
    <div className={styles.card}>
      {notice}
      <AdminForm action={registerAction} messages="Auth" submit={t("registerSubmit")}>
        <input type="hidden" name="next" value={back} />
        {mode.kind === "add" && <LinkConsent />}
        <label className={f.field}>
          <span>{t("nickname")}</span>
          <input
            name="nickname"
            required
            minLength={2}
            maxLength={32}
            autoComplete="username"
            className={f.input}
          />
          <span className={f.hint}>{t("nicknameHint")}</span>
        </label>
        <label className={f.field}>
          <span>{t("email")}</span>
          <input type="email" name="email" required autoComplete="email" className={f.input} />
        </label>
        <label className={f.field}>
          <span>{t("password")}</span>
          <input
            type="password"
            name="password"
            required
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            className={f.input}
          />
          <span className={f.hint}>{t("passwordHint", { min: PASSWORD_MIN })}</span>
        </label>
        <label className={styles.check}>
          <input type="checkbox" name="terms" required />
          <span>
            {t.rich("termsAccept", {
              terms: (chunks) => (
                <Link href="/terms" target="_blank">
                  {chunks}
                </Link>
              ),
              privacy: (chunks) => (
                <Link href="/privacy" target="_blank">
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>
      </AdminForm>
      <p className={styles.links}>
        <span>{t("haveAccount")}</span>
        <Link
          href={`/login?next=${encodeURIComponent(back)}${mode.kind === "add" ? "&add=1" : ""}`}
        >
          {t("loginLink")}
        </Link>
      </p>
    </div>
  );
}
