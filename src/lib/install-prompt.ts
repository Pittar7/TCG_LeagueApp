"use client";

// Systemowe okno „Zainstaluj aplikację” (Chrome, Edge na Androidzie i komputerze).
// Przeglądarka wysyła zdarzenie beforeinstallprompt raz, zaraz po wczytaniu strony, więc
// łapiemy je od razu (ten moduł ładuje się w layoucie) i trzymamy do kliknięcia przycisku.

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    notify();
  });
}

export type InstallState = "installed" | "prompt" | "ios" | "unsupported";

/** Stan instalacji w tej przeglądarce. */
export function installState(): InstallState {
  if (installed) return "installed";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if (deferred) return "prompt";
  // iPhone i iPad (także iPad udający komputer): tylko ręcznie przez „Udostępnij”
  const ios =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "unsupported";
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Otwiera systemowe okno instalacji. Zwraca true, gdy użytkownik zainstalował aplikację. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  notify();
  return outcome === "accepted";
}
