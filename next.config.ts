import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Wtyczka next-intl wczytuje konfigurację języka z src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Service worker zawsze świeży (inaczej telefon długo trzymałby starą wersję), z zasięgiem
  // na całą aplikację (12.65)
  async headers() {
    return [
      // Nagłówki bezpieczeństwa dla całej aplikacji (12.67): bez osadzania w cudzych ramkach,
      // bez zgadywania typów plików, ograniczony Referer, tylko HTTPS, wyłączone zbędne uprawnienia
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  experimental: {
    // Zdjęcia boosterów idą przez akcję serwera (do 6 zdjęć po ok. 0,5 MB). Domyślny limit to 1 MB.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default withNextIntl(nextConfig);
