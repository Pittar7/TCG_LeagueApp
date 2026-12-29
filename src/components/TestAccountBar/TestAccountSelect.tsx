"use client";

import { useTranslations } from "next-intl";
import { useRef, useTransition } from "react";
import { switchTestAccountAction } from "@/server/auth/test-account-actions";
import styles from "./TestAccountBar.module.css";

type Props = {
  current: string;
  options: { value: string; label: string }[];
};

/** Lista kont testowych. Wybór od razu przełącza konto (bez JavaScriptu: przycisk „Przełącz”). */
export function TestAccountSelect({ current, options }: Props) {
  const t = useTranslations("TestAccounts");
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      action={(formData) => startTransition(() => switchTestAccountAction(formData))}
      className={styles.form}
    >
      <label className={styles.field}>
        <span>{t("account")}</span>
        {/* key: po przełączeniu serwer podaje nowe konto, a lista ma je pokazać */}
        <select
          key={current}
          name="profileId"
          defaultValue={current}
          className={styles.select}
          disabled={pending}
          onChange={() => formRef.current?.requestSubmit()}
        >
          <option value="">{t("guest")}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={styles.submit}>
        {t("switch")}
      </button>
    </form>
  );
}
