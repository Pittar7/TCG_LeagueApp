"use client";

import { useTranslations } from "next-intl";
import type { ImportActionState } from "@/app/admin/cards/import/actions";
import styles from "./ActionMessage.module.css";

/** Komunikat po akcji importu. Ogłaszany przez czytniki ekranu (role="status" / "alert"). */
export function ActionMessage({ state }: { state: ImportActionState }) {
  const t = useTranslations("CardImport");
  if (!state) return null;

  if (state.status === "up-to-date") {
    return (
      <div role="status" className={`${styles.message} ${styles.success}`}>
        <p>{t("upToDate")}</p>
        <Warnings warnings={state.warnings} />
      </div>
    );
  }

  if (state.status === "source-errors") {
    return (
      <div role="alert" className={`${styles.message} ${styles.danger}`}>
        <p className={styles.title}>{t("sourceErrors")}</p>
        <ul className={styles.list}>
          {state.errors.slice(0, 30).map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
        {state.errors.length > 30 && <p>{t("andMore", { count: state.errors.length - 30 })}</p>}
        <Warnings warnings={state.warnings} />
      </div>
    );
  }

  return (
    <div role="alert" className={`${styles.message} ${styles.danger}`}>
      <p>{t(`failed.${state.code}`)}</p>
    </div>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  const t = useTranslations("CardImport");
  if (warnings.length === 0) return null;
  return (
    <>
      <p className={styles.title}>{t("warnings")}</p>
      <ul className={styles.list}>
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </>
  );
}
