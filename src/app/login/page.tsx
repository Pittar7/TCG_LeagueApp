import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { loginAction } from "@/app/account/actions";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import styles from "@/components/AuthCard/AuthCard.module.css";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { authMode } from "@/components/AuthCard/auth-mode";
import { AuthModeNotice, LinkConsent } from "@/components/AuthCard/AuthModeNotice";
import { safeNext } from "@/server/accounts/rules";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getTranslations("Auth");
  return (
    <>
      <PageHeader title={t("loginTitle")} />
      <Suspense>
        <LoginForm params={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginForm({ params }: { params: PageProps<"/login">["searchParams"] }) {
  const t = await getTranslations("Auth");
  const p = await params;
  const back = safeNext(typeof p.next === "string" ? p.next : null);
  const add = p.add === "1";
  const mode = await authMode(add);
  const notice = <AuthModeNotice mode={mode} back={back} expired={p.expired === "1"} />;
  if (mode.kind === "signed-in" || mode.kind === "full") {
    return <div className={styles.card}>{notice}</div>;
  }
  const addQuery = mode.kind === "add" ? "&add=1" : "";
  return (
    <div className={styles.card}>
      {notice}
      <AdminForm action={loginAction} messages="Auth" submit={t("loginSubmit")}>
        <input type="hidden" name="next" value={back} />
        {mode.kind === "add" && <LinkConsent />}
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
            autoComplete="current-password"
            className={f.input}
          />
        </label>
      </AdminForm>
      <p className={styles.links}>
        <span>{t("noAccount")}</span>
        <Link href={`/register?next=${encodeURIComponent(back)}${addQuery}`}>
          {t("registerLink")}
        </Link>
      </p>
      <p className={styles.muted}>{t("forgotLater")}</p>
    </div>
  );
}
