import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { InstallApp } from "@/components/Pwa/InstallApp";
import { AppearanceSettings } from "@/components/Appearance/AppearanceSettings";
import { getDb } from "@/db";
import { storedAppearance } from "@/server/accounts/settings";
import { getCurrentUser } from "@/server/auth/current-user";
import styles from "../account.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountNav");
  return { title: t("appearance") };
}

/** Konto → Wygląd: motyw, kontrast, rozmiar tekstu i tła (12.8). Działa też dla gościa. */
export default async function AccountAppearancePage() {
  const t = await getTranslations("AccountAppearance");
  return (
    <Suspense>
      <Settings lead={t("lead")} guestLead={t("guestLead")} />
    </Suspense>
  );
}

async function Settings({ lead, guestLead }: { lead: string; guestLead: string }) {
  const user = await getCurrentUser();
  const saved = user ? await storedAppearance(getDb(), user.profileId) : null;
  return (
    <div className={styles.page}>
      <p className={styles.muted}>{user ? lead : guestLead}</p>
      <AppearanceSettings signedIn={Boolean(user)} saved={saved} />
      <InstallApp variant="settings" />
    </div>
  );
}
