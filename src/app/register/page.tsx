import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { registerAction } from "@/app/account/actions";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import styles from "@/components/AuthCard/AuthCard.module.css";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { attemptKey } from "@/server/accounts/attempt-key";
import { ClaimError, findClaimable } from "@/server/accounts/claim";
import { authMode } from "@/components/AuthCard/auth-mode";
import { RepeatPassword } from "@/components/AuthCard/RepeatPassword";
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
    return (
      <div className={styles.card}>
        {notice}
        {typeof p.code === "string" && <p className={styles.notice}>{t("claimNewOnly")}</p>}
      </div>
    );
  }
  // Kod od organizatora (12.64): sprawdzony od razu, żeby pokazać, czyj profil przejmujesz
  const claim = typeof p.code === "string" && p.code.trim() ? await checkClaim(p.code) : null;
  const addQuery = mode.kind === "add" ? "&add=1" : "";
  return (
    <div className={styles.card}>
      {notice}
      {claim?.ok && (
        <p className={styles.notice}>{t("claimPreview", { nickname: claim.nickname })}</p>
      )}
      {claim && !claim.ok && (
        <p role="alert" className={styles.notice}>
          {t(`errors.${claim.code}`)}
        </p>
      )}
      {!claim?.ok && (
        <details className={styles.claim} open={Boolean(claim)}>
          <summary>{t("claimHave")}</summary>
          <form method="get" action="/register" className={f.form}>
            <input type="hidden" name="next" value={back} />
            {mode.kind === "add" && <input type="hidden" name="add" value="1" />}
            <label className={f.field}>
              <span>{t("claimCode")}</span>
              <input
                name="code"
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className={`${f.input} ${styles.code}`}
              />
              <span className={f.hint}>{t("claimHint")}</span>
            </label>
            <div className={f.submit}>
              <Button type="submit" size="sm" variant="secondary">
                {t("claimContinue")}
              </Button>
            </div>
          </form>
        </details>
      )}
      <AdminForm action={registerAction} messages="Auth" submit={t("registerSubmit")}>
        <input type="hidden" name="next" value={back} />
        {mode.kind === "add" && <LinkConsent />}
        {claim?.ok ? (
          <input type="hidden" name="claimCode" value={claim.code} />
        ) : (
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
        )}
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
        <RepeatPassword min={PASSWORD_MIN} max={PASSWORD_MAX} />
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
        <Link href={`/login?next=${encodeURIComponent(back)}${addQuery}`}>{t("loginLink")}</Link>
      </p>
    </div>
  );
}

type ClaimCheck = { ok: true; code: string; nickname: string } | { ok: false; code: string };

async function checkClaim(input: string): Promise<ClaimCheck> {
  try {
    const found = await findClaimable(getDb(), input, await attemptKey());
    return { ok: true, code: input.trim(), nickname: found.nickname };
  } catch (error) {
    if (error instanceof ClaimError) return { ok: false, code: error.code };
    throw error;
  }
}
