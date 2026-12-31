import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/db";
import { nicknameChangeRequired } from "@/server/accounts/settings";
import { getCurrentUser } from "@/server/auth/current-user";
import styles from "./NicknameBanner.module.css";

/** Pasek pod nagłówkiem, gdy organizator albo admin wymusił zmianę nicku (10.6). Musi być w Suspense. */
export async function NicknameBanner() {
  const user = await getCurrentUser();
  if (!user || !(await nicknameChangeRequired(getDb(), user.profileId))) return null;
  const t = await getTranslations("AccountProfile");
  return (
    <div className={styles.banner} role="status">
      <p>
        {t("bannerText")} <Link href="/account">{t("bannerLink")}</Link>
      </p>
    </div>
  );
}
