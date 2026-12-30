"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import f from "@/components/AdminForm/AdminForm.module.css";

export type SeasonOption = {
  id: string;
  label: string;
  starters: { id: string; name: string }[];
  /** Gracz nie ma jeszcze ID z oficjalnej aplikacji w grze tego sezonu. */
  needsOfficialId: boolean;
};

/** Pola „Dodaj do sezonu”: talie startowe zależą od wybranego sezonu. */
export function AddToSeasonFields({
  profileId,
  seasons,
}: {
  profileId: string;
  seasons: SeasonOption[];
}) {
  const t = useTranslations("PlayersAdmin");
  const [seasonId, setSeasonId] = useState(seasons[0]?.id ?? "");
  const season = seasons.find((s) => s.id === seasonId);
  return (
    <div className={f.grid}>
      <input type="hidden" name="profileId" value={profileId} />
      <label className={f.field}>
        <span>{t("season")}</span>
        <select
          name="seasonId"
          required
          className={f.input}
          value={seasonId}
          onChange={(e) => setSeasonId(e.target.value)}
        >
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className={f.field}>
        <span>{t("starter")}</span>
        {/* key: po zmianie sezonu lista talii zaczyna się od pierwszej */}
        <select key={seasonId} name="starterId" required className={f.input}>
          {season?.starters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {season && season.starters.length === 0 && (
          <span className={f.hint}>{t("noStarters")}</span>
        )}
      </label>
      {season?.needsOfficialId && (
        <label className={f.field}>
          <span>{t("officialId")}</span>
          <input name="officialId" required maxLength={40} className={f.input} />
        </label>
      )}
    </div>
  );
}
