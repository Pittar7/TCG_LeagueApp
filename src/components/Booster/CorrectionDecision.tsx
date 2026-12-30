"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { decideCorrectionAction } from "@/app/cards/boosters/extras-actions";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./BoosterDecision.module.css";

type Props = { correctionId: string; boosterId: string; mode: "admin" | "owner" };

/** Decyzja o zgłoszonej pomyłce: admin zatwierdza albo odrzuca (z komentarzem), gracz wycofuje. */
export function CorrectionDecision({ correctionId, boosterId, mode }: Props) {
  const t = useTranslations("Boosters");
  const [state, dispatch, pending] = useActionState(decideCorrectionAction, null);
  const [rejecting, setRejecting] = useState(false);
  const hidden = (
    <>
      <input type="hidden" name="correctionId" value={correctionId} />
      <input type="hidden" name="boosterId" value={boosterId} />
    </>
  );
  return (
    <div className={mode === "admin" ? styles.bar : styles.withdraw}>
      {mode === "admin" && <p className={styles.question}>{t("mistakeQuestion")}</p>}
      {mode === "owner" ? (
        <form onSubmit={keepFormValues(dispatch)} className={styles.buttons}>
          {hidden}
          <input type="hidden" name="as" value="withdraw" />
          <Button type="submit" variant="secondary" size="sm" disabled={pending}>
            {t("mistakeWithdraw")}
          </Button>
        </form>
      ) : rejecting ? (
        <form onSubmit={keepFormValues(dispatch)} className={styles.returnForm}>
          {hidden}
          <input type="hidden" name="as" value="reject" />
          <label className={styles.field}>
            <span>{t("mistakeRejectNote")}</span>
            <textarea
              name="note"
              required
              minLength={3}
              maxLength={500}
              rows={2}
              className={styles.input}
            />
          </label>
          <div className={styles.buttons}>
            <Button type="submit" variant="danger" disabled={pending}>
              {t("mistakeReject")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setRejecting(false)}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <div className={styles.buttons}>
          <form onSubmit={keepFormValues(dispatch)}>
            {hidden}
            <input type="hidden" name="as" value="approve" />
            <Button type="submit" disabled={pending}>
              {t("mistakeApprove")}
            </Button>
          </form>
          <Button type="button" variant="secondary" onClick={() => setRejecting(true)}>
            {t("mistakeReject")}
          </Button>
        </div>
      )}
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {t(`errors.${state.code}`)}
        </p>
      )}
    </div>
  );
}
