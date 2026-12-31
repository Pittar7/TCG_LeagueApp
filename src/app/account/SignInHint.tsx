import Link from "next/link";
import { getTranslations } from "next-intl/server";
import auth from "@/components/AuthCard/AuthCard.module.css";
import styles from "./account.module.css";

/** Podstrona Konta dla gościa: tylko podpowiedź o logowaniu. */
export async function SignInHint() {
  const t = await getTranslations("Auth");
  return (
    <section className={styles.section}>
      <p>{t("signInFirst")}</p>
      <p className={auth.links}>
        <Link href="/login">{t("loginLink")}</Link>
        <Link href="/register">{t("registerLink")}</Link>
      </p>
    </section>
  );
}
