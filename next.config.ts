import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Wtyczka next-intl wczytuje konfigurację języka z src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};

export default withNextIntl(nextConfig);
