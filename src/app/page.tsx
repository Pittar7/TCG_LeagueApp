import { getTranslations } from "next-intl/server";
import { Button } from "@/components/Button/Button";
import styles from "./page.module.css";

const features = ["collection", "boosters", "tournaments"] as const;

export default async function HomePage() {
  const t = await getTranslations("Home");

  return (
    <main className={styles.main}>
      <section className={styles.hero}>
        <h1>{t("title")}</h1>
        <p className={styles.lead}>{t("lead")}</p>
        <div className={styles.actions}>
          <Button fullWidthOnMobile disabled>
            {t("signIn")}
          </Button>
          <Button variant="secondary" fullWidthOnMobile disabled>
            {t("learnMore")}
          </Button>
        </div>
      </section>

      <ul className={styles.features}>
        {features.map((key) => (
          <li key={key} className={styles.feature}>
            <h2>{t(`features.${key}.title`)}</h2>
            <p>{t(`features.${key}.text`)}</p>
            <span className={styles.badge}>{t("comingSoon")}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
