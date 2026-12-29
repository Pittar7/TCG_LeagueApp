"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { previewImportAction, type ImportActionState } from "@/app/admin/cards/import/actions";
import { Button } from "@/components/Button/Button";
import { ActionMessage } from "./ActionMessage";
import styles from "./ImportStart.module.css";

/** Przycisk „Pobierz dane z API” z wynikiem: brak zmian, błędy źródła albo przejście do podglądu. */
export function ImportStart() {
  const t = useTranslations("CardImport");
  const [state, action, pending] = useActionState<ImportActionState>(previewImportAction, null);

  return (
    <section className={styles.box} aria-labelledby="import-start">
      <h2 id="import-start">{t("startTitle")}</h2>
      <p className={styles.text}>{t("startText")}</p>
      <form action={action}>
        <Button type="submit" disabled={pending} fullWidthOnMobile>
          {pending ? t("fetching") : t("fetch")}
        </Button>
      </form>
      <ActionMessage state={state} />
    </section>
  );
}
