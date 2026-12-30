"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { saveMyColorsAction, type MyColorsState } from "@/app/cards/collection/actions";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./Collection.module.css";

/**
 * „Moje kolory” do postępu kolekcji. Gracz może je zmienić w każdej chwili,
 * np. gdy w połowie sezonu zmienia kolory talii. Czy wolno, ustala regulamin ligi.
 */
export function MyColorsForm({
  entryId,
  options,
  selected,
  isDefault,
}: {
  entryId: string;
  options: { value: string; label: string }[];
  selected: string[];
  isDefault: boolean;
}) {
  const t = useTranslations("Collection");
  const [state, action, pending] = useActionState<MyColorsState, FormData>(
    saveMyColorsAction,
    null,
  );
  const [chosen, setChosen] = useState(new Set(selected));
  const changed = chosen.size !== selected.length || selected.some((c) => !chosen.has(c));

  return (
    <form onSubmit={keepFormValues(action)} className={styles.colorsForm}>
      <input type="hidden" name="entryId" value={entryId} />
      <fieldset className={styles.colorsField}>
        <legend className="sr-only">{t("myColors")}</legend>
        <div className={styles.chips}>
          {options.map((o) => (
            <label key={o.value} className={styles.chip}>
              <input
                type="checkbox"
                name="colors"
                value={o.value}
                checked={chosen.has(o.value)}
                onChange={(e) =>
                  setChosen((c) => {
                    const next = new Set(c);
                    if (e.target.checked) next.add(o.value);
                    else next.delete(o.value);
                    return next;
                  })
                }
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className={styles.hint}>{isDefault ? t("myColorsDefault") : t("myColorsCustom")}</p>
      <div className={styles.colorsButtons}>
        <Button type="submit" size="sm" variant="secondary" disabled={pending || !changed}>
          {t("saveColors")}
        </Button>
        {!isDefault && (
          <Button type="submit" size="sm" variant="ghost" name="reset" value="1" disabled={pending}>
            {t("resetColors")}
          </Button>
        )}
      </div>
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {t("colorsFailed")}
        </p>
      )}
    </form>
  );
}
