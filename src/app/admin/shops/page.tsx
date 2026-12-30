import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { ColorField } from "@/components/ColorField/ColorField";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { isAllowed } from "@/server/admin-access";
import { listShopsAdmin } from "@/server/structure/service";
import styles from "../leagues/page.module.css";
import { createShopAction, updateShopAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ShopsAdmin");
  return { title: t("title") };
}

export default async function ShopsAdminPage() {
  const t = await getTranslations("ShopsAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <ShopsContent />
      </Suspense>
    </>
  );
}

async function ShopsContent() {
  const t = await getTranslations("ShopsAdmin");
  if (!(await isAllowed("shops.create"))) return <NoAccess />;
  const shops = await listShopsAdmin(getDb());

  return (
    <div className={styles.screen}>
      <section className={styles.card} aria-labelledby="new-shop">
        <h2 id="new-shop" className={styles.title}>
          {t("newTitle")}
        </h2>
        <AdminForm action={createShopAction} messages="ShopsAdmin" submit={t("create")} resetOnDone>
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("name")}</span>
              <input
                name="name"
                required
                minLength={2}
                maxLength={80}
                className={f.input}
                placeholder={t("namePlaceholder")}
              />
            </label>
            <label className={f.field}>
              <span>{t("slug")}</span>
              <input
                name="slug"
                maxLength={50}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                className={f.input}
                placeholder={t("slugPlaceholder")}
              />
              <span className={f.hint}>{t("slugHint")}</span>
            </label>
            <ColorField initial={null} />
          </div>
        </AdminForm>
      </section>

      <ul className={styles.list}>
        {shops.map((shop) => (
          <li key={shop.id} className={styles.item}>
            <div className={styles.head}>
              <strong className={styles.name}>{shop.name}</strong>
              <span className={styles.muted}>/leagues/{shop.slug}/…</span>
            </div>
            <AdminForm
              action={updateShopAction}
              messages="ShopsAdmin"
              submit={t("save")}
              variant="secondary"
            >
              <input type="hidden" name="id" value={shop.id} />
              <div className={f.grid}>
                <label className={f.field}>
                  <span>{t("name")}</span>
                  <input
                    name="name"
                    defaultValue={shop.name}
                    required
                    minLength={2}
                    maxLength={80}
                    className={f.input}
                  />
                </label>
                <ColorField initial={shop.accentColor} />
              </div>
            </AdminForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
