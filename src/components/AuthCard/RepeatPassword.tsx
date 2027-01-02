"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import f from "@/components/AdminForm/AdminForm.module.css";

/**
 * Pole „Powtórz hasło” (12.69). Przeglądarka nie wyśle formularza, gdy hasła się różnią;
 * serwer sprawdza to jeszcze raz. Porównuje z polem o nazwie `password` w tym samym formularzu.
 */
export function RepeatPassword({ min, max }: { min: number; max: number }) {
  const t = useTranslations("Auth");
  const input = useRef<HTMLInputElement>(null);

  function check() {
    const field = input.current;
    const original = field?.form?.elements.namedItem("password");
    if (!field || !(original instanceof HTMLInputElement)) return;
    field.setCustomValidity(
      field.value && field.value !== original.value ? t("errors.password-mismatch") : "",
    );
  }

  return (
    <label className={f.field}>
      <span>{t("passwordRepeat")}</span>
      <input
        ref={input}
        type="password"
        name="passwordRepeat"
        required
        minLength={min}
        maxLength={max}
        autoComplete="new-password"
        className={f.input}
        onInput={check}
        onBlur={check}
      />
    </label>
  );
}
