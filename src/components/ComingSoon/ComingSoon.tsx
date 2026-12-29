import { getTranslations } from "next-intl/server";
import styles from "./ComingSoon.module.css";

type Props = {
  /** Własny tekst zamiast domyślnego „Ta część aplikacji jest w budowie”. */
  text?: string;
};

/** Pusta sekcja, która dopiero powstanie. */
export async function ComingSoon({ text }: Props) {
  const t = await getTranslations("ComingSoon");

  return (
    <section className={styles.box}>
      <h2 className={styles.title}>{t("title")}</h2>
      <p>{text ?? t("text")}</p>
    </section>
  );
}
