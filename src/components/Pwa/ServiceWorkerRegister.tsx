"use client";

import { useEffect } from "react";
// Import uruchamia nasłuch na systemowe okno instalacji od pierwszego wczytania strony
import "@/lib/install-prompt";

/**
 * Rejestruje service worker (PWA, 12.65). Tylko w wersji produkcyjnej: w `npm run dev`
 * zapisane pliki przeszkadzałyby w odświeżaniu kodu. Nic nie wyświetla.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Bez service workera aplikacja działa normalnie, tylko bez ekranu „Brak internetu”
    });
  }, []);
  return null;
}
