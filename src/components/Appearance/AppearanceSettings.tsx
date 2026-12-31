"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { saveAppearanceAction } from "@/app/account/settings-actions";
import {
  CONTRAST_CHOICES,
  DEFAULT_APPEARANCE,
  TEXT_SIZES,
  THEME_CHOICES,
  applyAppearance,
  readLocalAppearance,
  type Appearance,
} from "@/lib/appearance";
import styles from "./AppearanceSettings.module.css";

/**
 * Konto → Wygląd (12.8). Zmiana działa od razu. Zalogowany ma ją zapisaną przy koncie,
 * gość tylko w tej przeglądarce.
 * Telefon: grupy jedna pod drugą, przyciski wyboru zawijane. Komputer: grupy w dwóch kolumnach.
 */
export function AppearanceSettings({
  signedIn,
  saved,
}: {
  signedIn: boolean;
  /** Ustawienia zapisane przy koncie (null: gość albo jeszcze nic nie zapisano). */
  saved: Appearance | null;
}) {
  const t = useTranslations("AccountAppearance");
  const [value, setValue] = useState<Appearance>(saved ?? DEFAULT_APPEARANCE);
  const [status, setStatus] = useState<"idle" | "saved" | "local" | "failed">("idle");
  const [pending, startTransition] = useTransition();

  // Bez zapisu przy koncie pokazujemy ustawienia z tej przeglądarki
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- odczyt localStorage po zamontowaniu
    if (!saved) setValue(readLocalAppearance());
  }, [saved]);

  function change(next: Appearance) {
    setValue(next);
    applyAppearance(next);
    if (!signedIn) {
      setStatus("local");
      return;
    }
    startTransition(async () => {
      try {
        setStatus((await saveAppearanceAction(next)) ? "saved" : "local");
      } catch {
        setStatus("failed");
      }
    });
  }

  return (
    <div className={styles.settings}>
      <Group legend={t("theme")}>
        {THEME_CHOICES.map((choice) => (
          <Choice
            key={choice}
            name="theme"
            label={t(`themes.${choice}`)}
            checked={value.theme === choice}
            onChange={() => change({ ...value, theme: choice })}
          />
        ))}
      </Group>
      <Group legend={t("contrast")}>
        {CONTRAST_CHOICES.map((choice) => (
          <Choice
            key={choice}
            name="contrast"
            label={t(`contrasts.${choice}`)}
            checked={value.contrast === choice}
            onChange={() => change({ ...value, contrast: choice })}
          />
        ))}
      </Group>
      <Group legend={t("textSize")}>
        {TEXT_SIZES.map((size) => (
          <Choice
            key={size}
            name="textSize"
            label={`${size}%`}
            checked={value.textSize === size}
            onChange={() => change({ ...value, textSize: size })}
          />
        ))}
      </Group>
      <Group legend={t("backgrounds")} hint={t("backgroundsHint")}>
        <Choice
          name="backgrounds"
          label={t("on")}
          checked={value.backgrounds}
          onChange={() => change({ ...value, backgrounds: true })}
        />
        <Choice
          name="backgrounds"
          label={t("off")}
          checked={!value.backgrounds}
          onChange={() => change({ ...value, backgrounds: false })}
        />
      </Group>
      <p role="status" className={styles.status}>
        {pending ? t("saving") : status === "idle" ? "" : t(`status.${status}`)}
      </p>
    </div>
  );
}

function Group({
  legend,
  hint,
  children,
}: {
  legend: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {hint && <p className={styles.hint}>{hint}</p>}
      <div className={styles.choices}>{children}</div>
    </fieldset>
  );
}

function Choice({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className={styles.choice}>
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}
