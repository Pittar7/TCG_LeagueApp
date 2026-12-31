"use client";

import { useEffect, useRef } from "react";
import { saveAppearanceAction } from "@/app/account/settings-actions";
import {
  applyAppearance,
  readLocalAppearance,
  sameAppearance,
  type Appearance,
} from "@/lib/appearance";

/**
 * Wygląd zapisany przy koncie trafia do tej przeglądarki (np. pierwsze logowanie na nowym
 * telefonie). Gdy konto nie ma jeszcze zapisu, wysyłamy ustawienia z tej przeglądarki.
 * Działa raz po wejściu na stronę; nic nie wyświetla.
 */
export function AppearanceSync({ saved }: { saved: Appearance | null }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const local = readLocalAppearance();
    if (!saved) {
      void saveAppearanceAction(local).catch(() => undefined);
    } else if (!sameAppearance(saved, local)) {
      applyAppearance(saved);
    }
  }, [saved]);
  return null;
}
