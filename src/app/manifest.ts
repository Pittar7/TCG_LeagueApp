import type { MetadataRoute } from "next";

/*
 * Manifest aplikacji (PWA, specyfikacja 12.14, 12.65): po dodaniu do ekranu głównego aplikacja
 * otwiera się bez paska przeglądarki. Nazwa i ikony są tymczasowe do czasu wyboru marki (#27):
 * wtedy zmienia się tylko ten plik i pliki w public/icons.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Liga TCG",
    short_name: "Liga TCG",
    description: "Kolekcje, boostery i wyniki ligi karcianej w jednym miejscu.",
    lang: "pl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    // Kolor paska nagłówka (--color-header-bg) i tła strony (--color-bg) w jasnym motywie
    theme_color: "#1c2a4a",
    background_color: "#e4e9f0",
    categories: ["games", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
