// Service worker aplikacji (PWA, specyfikacja 12.65).
// Zapisuje w telefonie tylko pliki aplikacji (skrypty, style, czcionki, ikony) i ekran
// „Brak internetu”. Strony z danymi (kolekcja, boostery, konto) zawsze idą z serwera, więc na
// wspólnym telefonie nie zostaje cudza kolekcja, a dane nie są nieaktualne.
// Zmiana VERSION usuwa stare pliki z pamięci przy następnym wejściu.

const VERSION = "v1";
const CACHE = `app-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Pliki z niezmiennymi nazwami (Next.js dodaje do nich skrót zawartości) i ikony
const isStaticAsset = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Otwieranie strony: zawsze z serwera; bez internetu ekran „Brak internetu”
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL).then((r) => r || Response.error())),
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
  // Wszystko inne (dane, akcje serwera, zdjęcia boosterów): zwykłe zapytanie, bez zapisu
});
