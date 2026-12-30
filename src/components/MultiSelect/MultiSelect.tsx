"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "./MultiSelect.module.css";

type Option = { value: string; label: string };

type Props = {
  /** Nazwa pola w formularzu (każda zaznaczona wartość to osobny wpis). */
  name: string;
  label: string;
  options: Option[];
  selected: string[];
  /** Wywoływane po „Zaznacz wszystkie” i „Wyczyść” (zwykłe kliknięcie checkboxa formularz widzi sam). */
  onChange?: () => void;
};

/**
 * Rozwijana lista z checkboxami i polem „Szukaj…”, które zawęża listę.
 * Checkboxy są zwykłymi polami formularza, więc wartości trafiają do adresu jak wcześniej.
 * Pole wyszukiwania nie ma nazwy, więc nie trafia do formularza.
 */
export function MultiSelect({ name, label, options, selected, onChange }: Props) {
  const t = useTranslations("MultiSelect");
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(selected));

  // Zmiana z zewnątrz (np. „Wyczyść filtry” albo nowy adres) aktualizuje zaznaczenie.
  const selectedKey = selected.join("\u0000");
  const [lastKey, setLastKey] = useState(selectedKey);
  if (selectedKey !== lastKey) {
    setLastKey(selectedKey);
    setChosen(new Set(selected));
  }

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const wanted = query.trim().toLocaleLowerCase();
  const visible = wanted
    ? options.filter((o) => o.label.toLocaleLowerCase().includes(wanted))
    : options;
  const chosenLabels = options.filter((o) => chosen.has(o.value)).map((o) => o.label);
  const summary =
    chosenLabels.length === 0
      ? label
      : chosenLabels.length <= 2
        ? `${label}: ${chosenLabels.join(", ")}`
        : `${label} (${chosenLabels.length})`;

  function update(next: Set<string>) {
    setChosen(next);
    // Formularz czyta checkboxy po wyrenderowaniu, dlatego odświeżenie dopiero w następnej klatce.
    requestAnimationFrame(() => onChange?.());
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
      rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }
  }

  return (
    <div ref={rootRef} className={styles.root} onKeyDown={onKeyDown}>
      <button
        type="button"
        className={`${styles.trigger} ${chosen.size > 0 ? styles.active : ""}`}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={styles.summary}>{summary}</span>
        <span aria-hidden="true" className={styles.caret}>
          ▾
        </span>
      </button>

      {/* Checkboxy zostają w formularzu także przy zamkniętej liście */}
      <div
        id={`${id}-panel`}
        className={styles.panel}
        hidden={!open}
        role="group"
        aria-label={label}
      >
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          aria-label={t("searchIn", { label })}
          className={styles.search}
          data-ignore
          autoComplete="off"
        />
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.tool}
            onClick={() => update(new Set([...chosen, ...visible.map((o) => o.value)]))}
          >
            {wanted ? t("selectShown") : t("selectAll")}
          </button>
          <button
            type="button"
            className={styles.tool}
            onClick={() => update(new Set())}
            disabled={chosen.size === 0}
          >
            {t("clear")}
          </button>
        </div>
        <ul className={styles.list}>
          {options.map((o) => (
            <li key={o.value} hidden={!visible.includes(o)}>
              <label className={styles.option}>
                <input
                  type="checkbox"
                  name={name}
                  value={o.value}
                  checked={chosen.has(o.value)}
                  onChange={(e) => {
                    // Zmiana checkboxa dociera do formularza sama (zdarzenie change).
                    const next = new Set(chosen);
                    if (e.target.checked) next.add(o.value);
                    else next.delete(o.value);
                    setChosen(next);
                  }}
                />
                <span>{o.label}</span>
              </label>
            </li>
          ))}
        </ul>
        {visible.length === 0 && <p className={styles.empty}>{t("noMatch")}</p>}
      </div>
    </div>
  );
}
