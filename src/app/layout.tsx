import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { AppFooter } from "@/components/AppFooter/AppFooter";
import { ServiceWorkerRegister } from "@/components/Pwa/ServiceWorkerRegister";
import { NicknameBanner } from "@/components/AccountStatus/NicknameBanner";
import { AppHeader } from "@/components/AppHeader/AppHeader";
import { NoScriptNotice } from "@/components/NoScriptNotice/NoScriptNotice";
import { SkipLink } from "@/components/SkipLink/SkipLink";
import { TestAccountBar } from "@/components/TestAccountBar/TestAccountBar";
import { Suspense } from "react";
import "@/styles/tokens.css";
import "@/styles/base.css";
import styles from "./layout.module.css";

// Czcionki leżą w src/fonts i są serwowane z naszej aplikacji, bez łączenia z Google.
const hanken = localFont({
  src: "../fonts/hanken-grotesk-variable.woff2",
  weight: "100 900",
  variable: "--font-hanken",
});

const chakra = localFont({
  src: [
    { path: "../fonts/chakra-petch-500.woff2", weight: "500" },
    { path: "../fonts/chakra-petch-600.woff2", weight: "600" },
    { path: "../fonts/chakra-petch-700.woff2", weight: "700" },
  ],
  variable: "--font-chakra",
});

/*
 * Ustawienia wyglądu zapisane w przeglądarce stosujemy przed pierwszym wyświetleniem,
 * żeby strona nie mignęła w złym motywie. Bez zapisanego wyboru działa ustawienie systemu.
 */
// Skrypt przed pierwszym wyświetleniem: oznacza, że działa JavaScript (data-js),
// i stosuje zapisany wygląd. Elementy, które bez JavaScriptu nie działają (np. zwijanie filtrów),
// są ukrywane dopiero przy data-js.
const applyAppearance = `(function(){var d=document.documentElement;d.dataset.js="on";try{var s=localStorage;var t=s.getItem("theme");if(t==="light"||t==="dark")d.dataset.theme=t;var c=s.getItem("contrast");if(c==="more"||(c!=="normal"&&matchMedia("(prefers-contrast: more)").matches))d.dataset.contrast="more";var z=s.getItem("textSize");if(z==="125"||z==="150")d.dataset.textSize=z;if(s.getItem("backgrounds")==="off")d.dataset.backgrounds="off";}catch(e){}})()`;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return {
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("description"),
    // PWA (12.65): ikona i wygląd po dodaniu do ekranu głównego iPhone'a
    appleWebApp: { capable: true, title: t("name"), statusBarStyle: "black-translucent" },
    icons: { apple: "/icons/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Treść może sięgać pod wycięcie ekranu; odstępy daje env(safe-area-inset-*) w CSS
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1c2a4a" },
    { media: "(prefers-color-scheme: dark)", color: "#0a101d" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      className={`${hanken.variable} ${chakra.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyAppearance }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <SkipLink />
          <ServiceWorkerRegister />
          <NoScriptNotice />
          {/* Tylko w trybie deweloperskim: wybór konta testowego */}
          <Suspense>
            <TestAccountBar />
          </Suspense>
          <AppHeader />
          {/* Pasek „Wybierz nowy nick”, gdy admin wymusił zmianę (10.6) */}
          <Suspense>
            <NicknameBanner />
          </Suspense>
          {/* tabIndex -1: link „Przejdź do treści” przenosi tu fokus klawiatury */}
          <main id="main-content" tabIndex={-1} className={styles.main}>
            {children}
          </main>
          <AppFooter />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
