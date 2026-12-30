"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import {
  adminReturnBoosterAction,
  approveBoosterAction,
  confirmBoosterAction,
  returnBoosterAction,
  withdrawBoosterAction,
  type BoosterActionState,
} from "@/app/cards/boosters/actions";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./BoosterDecision.module.css";

function Message({ state }: { state: BoosterActionState }) {
  const t = useTranslations("Boosters");
  if (state?.status === "failed") {
    return (
      <p role="alert" className={styles.error}>
        {t(`errors.${state.code}`)}
      </p>
    );
  }
  return null;
}

/**
 * Pasek decyzji: świadka („Potwierdź”) albo admina przy boosterze ponad limit („Zatwierdź”).
 * Na telefonie przyklejony u dołu ekranu. „Odeślij” wymaga komentarza.
 */
export function WitnessBar({ id, mode = "witness" }: { id: string; mode?: "witness" | "admin" }) {
  const t = useTranslations("Boosters");
  const admin = mode === "admin";
  const [confirmState, confirm, confirming] = useActionState(
    admin ? approveBoosterAction : confirmBoosterAction,
    null,
  );
  const [returnState, sendBack, returning] = useActionState(
    admin ? adminReturnBoosterAction : returnBoosterAction,
    null,
  );
  const [showReturn, setShowReturn] = useState(false);
  const state = returnState ?? confirmState;

  return (
    <div className={styles.bar}>
      <p className={styles.question}>{admin ? t("adminQuestion") : t("witnessQuestion")}</p>
      {showReturn ? (
        <form onSubmit={keepFormValues(sendBack)} className={styles.returnForm}>
          <input type="hidden" name="id" value={id} />
          <label className={styles.field}>
            <span>{t("returnNote")}</span>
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
            <Button type="submit" variant="danger" disabled={returning}>
              {t("sendBack")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setShowReturn(false)}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <div className={styles.buttons}>
          <form onSubmit={keepFormValues(confirm)}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" disabled={confirming}>
              {admin ? t("approve") : t("confirm")}
            </Button>
          </form>
          <Button type="button" variant="secondary" onClick={() => setShowReturn(true)}>
            {t("returnStart")}
          </Button>
        </div>
      )}
      <Message state={state} />
    </div>
  );
}

export function WithdrawButton({ id }: { id: string }) {
  const t = useTranslations("Boosters");
  const [state, withdraw, pending] = useActionState(withdrawBoosterAction, null);
  const [asking, setAsking] = useState(false);
  return (
    <div className={styles.withdraw}>
      {asking ? (
        <form onSubmit={keepFormValues(withdraw)} className={styles.buttons}>
          <input type="hidden" name="id" value={id} />
          <span>{t("withdrawQuestion")}</span>
          <Button type="submit" variant="danger" size="sm" disabled={pending}>
            {t("withdrawYes")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
            {t("cancel")}
          </Button>
        </form>
      ) : (
        <Button type="button" variant="secondary" size="sm" onClick={() => setAsking(true)}>
          {t("withdraw")}
        </Button>
      )}
      <Message state={state} />
    </div>
  );
}
