"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { clearDatabaseAction, type RulesActionState } from "@/app/admin/cards/rules/actions";
import { Button } from "@/components/Button/Button";
import styles from "./ClearDatabase.module.css";

/**
 * „Wyczyść bazę kart”: usuwa wszystkie karty, wersje i dodatki gry.
 * Wymaga wpisania nazwy gry. Działa tylko, gdy żadna karta nie jest użyta.
 */
export function ClearDatabase({ gameName }: { gameName: string }) {
  const t = useTranslations("CardRules.clear");
  const [state, action, pending] = useActionState<RulesActionState, FormData>(
    clearDatabaseAction,
    null,
  );
  const [typed, setTyped] = useState("");

  return (
    <section className={styles.box} aria-labelledby="clear-db">
      <h2 id="clear-db" className={styles.title}>
        {t("title")}
      </h2>
      <p>{t("text")}</p>
      <form action={action} className={styles.form}>
        <label className={styles.field}>
          <span>{t("confirmLabel", { name: gameName })}</span>
          <input
            name="confirmName"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className={styles.input}
          />
        </label>
        <div>
          <Button
            type="submit"
            variant="danger"
            size="sm"
            disabled={pending || typed.trim() !== gameName}
          >
            {t("button")}
          </Button>
        </div>
      </form>
      {state?.status === "cleared" && (
        <p role="status" className={styles.success}>
          {t("done", state.counts)}
        </p>
      )}
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {state.code === "in-use"
            ? t("inUse")
            : state.code === "confirm-mismatch"
              ? t("mismatch")
              : t("failed")}
        </p>
      )}
    </section>
  );
}
