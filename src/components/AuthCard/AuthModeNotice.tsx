import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { AuthMode } from "./auth-mode";
import styles from "./AuthCard.module.css";

/** Informacja nad formularzem logowania i rejestracji przy przełączniku kont (12.63). */
export async function AuthModeNotice({
  mode,
  back,
  expired,
}: {
  mode: AuthMode;
  back: string;
  expired: boolean;
}) {
  const t = await getTranslations("AccountMenu");
  return (
    <>
      {expired && <p className={styles.notice}>{t("expired")}</p>}
      {mode.kind === "add" && <p className={styles.notice}>{t("addLead")}</p>}
      {mode.kind === "full" && <p className={styles.notice}>{t("full")}</p>}
      {mode.kind === "signed-in" && (
        <div className={styles.notice}>
          <p>{t("alreadySignedIn", { nickname: mode.nickname })}</p>
          <p className={styles.links}>
            <Link href={`/login?add=1&next=${encodeURIComponent(back)}`}>{t("add")}</Link>
            <Link href="/account">{t("account")}</Link>
          </p>
        </div>
      )}
    </>
  );
}

/** Obowiązkowa zgoda na powiązanie kont przy „Dodaj konto”. */
export async function LinkConsent() {
  const t = await getTranslations("AccountMenu");
  return (
    <>
      <input type="hidden" name="add" value="1" />
      <label className={styles.check}>
        <input type="checkbox" name="link" required />
        <span>{t("linkConsent")}</span>
      </label>
    </>
  );
}
