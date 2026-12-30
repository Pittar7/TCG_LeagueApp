"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import f from "@/components/AdminForm/AdminForm.module.css";
import { accentReadable } from "@/server/structure/rules";
import styles from "./ColorField.module.css";

/**
 * Kolor sklepu z podglądem w obu motywach. Sprawdzenie czytelności działa od razu,
 * a serwer sprawdza je jeszcze raz przy zapisie.
 */
export function ColorField({ initial }: { initial: string | null }) {
  const t = useTranslations("ShopsAdmin");
  const [use, setUse] = useState(initial !== null);
  const [color, setColor] = useState(initial ?? "#2f6fd0");
  const readable = accentReadable(color);
  const ref = useRef<HTMLFieldSetElement>(null);

  // Po wyczyszczeniu formularza (np. po założeniu sklepu) wróć do stanu początkowego
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const reset = () => {
      setUse(initial !== null);
      setColor(initial ?? "#2f6fd0");
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [initial]);

  return (
    <fieldset ref={ref} className={styles.field}>
      <legend className={styles.legend}>{t("color")}</legend>
      <label className={styles.check}>
        <input
          type="checkbox"
          name="useColor"
          checked={use}
          onChange={(e) => setUse(e.target.checked)}
        />
        <span>{t("useColor")}</span>
      </label>
      {use && (
        <>
          <div className={styles.row}>
            <input
              type="color"
              name="accentColor"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className={styles.picker}
              aria-label={t("color")}
            />
            <code>{color}</code>
          </div>
          <div className={styles.previews}>
            <Preview color={color} theme="light" label={t("light")} />
            <Preview color={color} theme="dark" label={t("dark")} />
          </div>
          {(!readable.light || !readable.dark) && (
            <p className={styles.warning}>
              {t("unreadable", { theme: !readable.light ? t("light") : t("dark") })}
            </p>
          )}
        </>
      )}
      {!use && <p className={f.hint}>{t("noColor")}</p>}
    </fieldset>
  );
}

/** Próbka koloru na tle motywu. Kolor ustawiany przez ref, bo atrybut style jest zakazany. */
function Preview({
  color,
  theme,
  label,
}: {
  color: string;
  theme: "light" | "dark";
  label: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.style.setProperty("--accent", color);
  }, [color]);
  return (
    <span ref={ref} className={`${styles.preview} ${styles[theme]}`}>
      {label}
    </span>
  );
}
