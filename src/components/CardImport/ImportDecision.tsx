"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import {
  applyImportAction,
  cancelImportAction,
  type ImportActionState,
} from "@/app/admin/cards/import/actions";
import { Button } from "@/components/Button/Button";
import { ActionMessage } from "./ActionMessage";
import styles from "./ImportDecision.module.css";

/** „Zapisz zmiany” i „Anuluj” dla podglądu importu. */
export function ImportDecision({ importId }: { importId: string }) {
  const t = useTranslations("CardImport");
  const [applyState, apply, applying] = useActionState<ImportActionState, FormData>(
    applyImportAction,
    null,
  );
  const [cancelState, cancel, cancelling] = useActionState<ImportActionState, FormData>(
    cancelImportAction,
    null,
  );
  const busy = applying || cancelling;

  return (
    <div className={styles.decision}>
      <p className={styles.text}>{t("decisionText")}</p>
      <div className={styles.buttons}>
        <form action={apply}>
          <input type="hidden" name="importId" value={importId} />
          <Button type="submit" disabled={busy} fullWidthOnMobile>
            {applying ? t("applying") : t("apply")}
          </Button>
        </form>
        <form action={cancel}>
          <input type="hidden" name="importId" value={importId} />
          <Button type="submit" variant="secondary" disabled={busy} fullWidthOnMobile>
            {cancelling ? t("cancelling") : t("cancel")}
          </Button>
        </form>
      </div>
      <ActionMessage state={applyState ?? cancelState} />
    </div>
  );
}
