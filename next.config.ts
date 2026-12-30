import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Wtyczka next-intl wczytuje konfigurację języka z src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Zdjęcia boosterów idą przez akcję serwera (do 6 zdjęć po ok. 0,5 MB). Domyślny limit to 1 MB.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default withNextIntl(nextConfig);
