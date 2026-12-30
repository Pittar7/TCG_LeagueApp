"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./AdminForm.module.css";

export type AdminFormState = null | { status: "done" } | { status: "failed"; code: string };

type Props = {
  action: (state: AdminFormState, formData: FormData) => Promise<AdminFormState>;
  /** Przestrzeń tekstów z komunikatami: `${messages}.errors.<kod>` i `${messages}.done`. */
  messages: string;
  submit: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  /** Po udanym zapisie wyczyść pola (np. formularz „Nowa liga”). */
  resetOnDone?: boolean;
  /** Układ w jednym wierszu (np. „Zmień nazwę” obok pola). */
  inline?: boolean;
  children?: ReactNode;
};

/**
 * Formularz Panelu z akcją serwera: pola przychodzą z serwera jako children,
 * a komunikat o wyniku i blokada przycisku podczas zapisu są tutaj.
 */
export function AdminForm({
  action,
  messages,
  submit,
  variant = "primary",
  resetOnDone = false,
  inline = false,
  children,
}: Props) {
  const t = useTranslations(messages);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<AdminFormState, FormData>(action, null);

  useEffect(() => {
    if (resetOnDone && state?.status === "done") formRef.current?.reset();
  }, [state, resetOnDone]);

  return (
    <form
      ref={formRef}
      onSubmit={keepFormValues(dispatch)}
      className={inline ? styles.inline : styles.form}
    >
      {children}
      <div className={styles.submit}>
        <Button type="submit" size="sm" variant={variant} disabled={pending}>
          {submit}
        </Button>
      </div>
      {state?.status === "done" && (
        <p role="status" className={styles.done}>
          {t("done")}
        </p>
      )}
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {t(`errors.${state.code}`)}
        </p>
      )}
    </form>
  );
}
