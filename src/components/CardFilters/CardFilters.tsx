"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/Button/Button";
import styles from "./CardFilters.module.css";

type Option = { value: string; label: string };

type Props = {
  /** Aktualne wartości, z adresu strony. */
  values: {
    q: string;
    colors: string[];
    types: string[];
    rarities: string[];
    cost: string | null;
    set: string | null;
    subtype: string;
    sort: string;
    view: string;
  };
  colors: Option[];
  types: Option[];
  rarities: Option[];
  costs: Option[];
  sets: Option[];
  subtypes: string[];
  sorts: Option[];
  activeCount: number;
  /** Dodatkowe pola na początku panelu (np. filtr posiadania w Kolekcji). */
  extra?: ReactNode;
  /** Wartości, które zawsze zostają w adresie, także po „Wyczyść” (np. wybrany sezon). */
  keep?: Record<string, string>;
};

// Ile milisekund czekać po wpisaniu znaku, zanim wynik się odświeży.
const TYPING_DELAY = 350;

/*
 * Filtry Bazy kart. Wynik odświeża się sam po każdej zmianie (pola tekstowe z opóźnieniem),
 * a na wąskim ekranie panel jest zwinięty pod przyciskiem „Filtry (2)”.
 * Pod spodem to zwykły formularz GET z przyciskiem „Filtruj”, więc wartości zawsze trafiają do adresu.
 */
export function CardFilters({
  values,
  colors,
  types,
  rarities,
  costs,
  sets,
  subtypes,
  sorts,
  activeCount,
  extra,
  keep = {},
}: Props) {
  const t = useTranslations("CardDatabase.filters");
  const router = useRouter();
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const [collapsed, setCollapsed] = useState(true);
  const panelId = useId();
  const subtypeListId = useId();

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  function apply() {
    const form = formRef.current;
    if (!form) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === "string" && value.trim() !== "") params.append(key, value.trim());
    }
    if (params.get("sort") === "name") params.delete("sort");
    if (params.get("view") === "grid") params.delete("view");
    const search = params.toString();
    startTransition(() => {
      router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
    });
  }

  function onChange(event: FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLInputElement;
    clearTimeout(typingTimer.current);
    if (target.type === "search" || target.type === "text") {
      typingTimer.current = setTimeout(apply, TYPING_DELAY);
    } else {
      apply();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearTimeout(typingTimer.current);
    apply();
  }

  // Czyści filtry w formularzu (sortowanie i widok zostają) i odświeża wynik.
  function reset() {
    const form = formRef.current;
    if (!form) return;
    for (const element of Array.from(form.elements)) {
      if (element instanceof HTMLInputElement) {
        if (element.dataset.keep !== undefined) continue;
        if (element.type === "checkbox") element.checked = false;
        else if (element.name !== "view") element.value = "";
      } else if (element instanceof HTMLSelectElement && element.name !== "sort") {
        element.value = "";
      }
    }
    apply();
  }

  return (
    <form
      ref={formRef}
      action={pathname}
      method="get"
      className={styles.form}
      onChange={onChange}
      onSubmit={onSubmit}
      role="search"
      aria-busy={pending}
    >
      <div className={styles.searchRow}>
        <label className={styles.searchLabel}>
          <span className="sr-only">{t("search")}</span>
          <input
            type="search"
            name="q"
            defaultValue={values.q}
            placeholder={t("searchPlaceholder")}
            className={styles.input}
            enterKeyHint="search"
          />
        </label>
        <label className={styles.sort}>
          <span className="sr-only">{t("sort")}</span>
          <select name="sort" defaultValue={values.sort} className={styles.input}>
            {sorts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={!collapsed}
          aria-controls={panelId}
          onClick={() => setCollapsed((c) => !c)}
        >
          {activeCount > 0 ? t("toggleCount", { count: activeCount }) : t("toggle")}
        </button>
      </div>

      <div id={panelId} className={styles.panel} data-collapsed={collapsed ? "true" : "false"}>
        {extra}
        <CheckGroup legend={t("color")} name="color" options={colors} selected={values.colors} />
        <CheckGroup legend={t("type")} name="type" options={types} selected={values.types} />
        <CheckGroup
          legend={t("rarity")}
          name="rarity"
          options={rarities}
          selected={values.rarities}
        />

        <div className={styles.selects}>
          <label className={styles.field}>
            <span>{t("cost")}</span>
            <select name="cost" defaultValue={values.cost ?? ""} className={styles.input}>
              <option value="">{t("any")}</option>
              {costs.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>{t("set")}</span>
            <select name="set" defaultValue={values.set ?? ""} className={styles.input}>
              <option value="">{t("any")}</option>
              {sets.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>{t("subtype")}</span>
            <input
              type="text"
              name="subtype"
              list={subtypeListId}
              defaultValue={values.subtype}
              placeholder={t("subtypePlaceholder")}
              className={styles.input}
              autoComplete="off"
            />
            <datalist id={subtypeListId}>
              {subtypes.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
        </div>

        <div className={styles.actions}>
          <span className={styles.applyButton}>
            <Button type="submit" variant="secondary" size="sm">
              {t("apply")}
            </Button>
          </span>
          {activeCount > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={reset}>
              {t("reset")}
            </Button>
          )}
        </div>
      </div>

      {/* Widok (siatka/tabela) zmienia pasek nad wynikami, tu tylko go zachowujemy */}
      <input type="hidden" name="view" value={values.view} />
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} data-keep />
      ))}
    </form>
  );
}

function CheckGroup({
  legend,
  name,
  options,
  selected,
}: {
  legend: string;
  name: string;
  options: Option[];
  selected: string[];
}) {
  return (
    <fieldset className={styles.group}>
      <legend>{legend}</legend>
      <div className={styles.chips}>
        {options.map((o) => (
          <label key={o.value} className={styles.chip}>
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={selected.includes(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
