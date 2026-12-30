import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { isAllowed } from "@/server/admin-access";
import { GRANTABLE_ROLES, listGrants } from "@/server/roles/service";
import { listGames, listShopsAdmin } from "@/server/structure/service";
import styles from "../leagues/page.module.css";
import { grantRoleAction, revokeRoleAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("RolesAdmin");
  return { title: t("title") };
}

export default async function RolesAdminPage() {
  const t = await getTranslations("RolesAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <RolesContent />
      </Suspense>
    </>
  );
}

async function RolesContent() {
  const t = await getTranslations("RolesAdmin");
  if (!(await isAllowed("roles.manage"))) return <NoAccess />;
  const db = getDb();
  const [shops, games, grants] = await Promise.all([
    listShopsAdmin(db),
    listGames(db),
    listGrants(db),
  ]);

  return (
    <div className={styles.screen}>
      <section className={styles.card} aria-labelledby="grant">
        <h2 id="grant" className={styles.title}>
          {t("grantTitle")}
        </h2>
        <AdminForm action={grantRoleAction} messages="RolesAdmin" submit={t("grant")} resetOnDone>
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("nickname")}</span>
              <input
                name="nickname"
                required
                maxLength={40}
                className={f.input}
                autoComplete="off"
              />
            </label>
            <label className={f.field}>
              <span>{t("role")}</span>
              <select name="role" required className={f.input}>
                {GRANTABLE_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {t(`roles.${role}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("shop")}</span>
              <select name="shopId" required className={f.input}>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("game")}</span>
              <select name="gameId" className={f.input}>
                <option value="">{t("allGames")}</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("validFrom")}</span>
              <input type="date" name="validFrom" className={f.input} />
            </label>
            <label className={f.field}>
              <span>{t("validTo")}</span>
              <input type="date" name="validTo" className={f.input} />
            </label>
          </div>
          <p className={f.hint}>{t("hint")}</p>
        </AdminForm>
      </section>

      <section aria-labelledby="current" className={styles.screen}>
        <h2 id="current" className={styles.title}>
          {t("currentTitle")}
        </h2>
        <ul className={styles.list}>
          {grants.map((g) => (
            <li key={g.id} className={styles.item}>
              <div className={styles.head}>
                <strong className={styles.name}>
                  {g.nickname} · {t(`roles.${g.role}`)}
                </strong>
                <span className={styles.muted}>
                  {g.shopName ?? t("allShops")} · {g.gameName ?? t("allGames")}
                  {(g.validFrom || g.validTo) &&
                    ` · ${t("period", { from: g.validFrom ?? "…", to: g.validTo ?? "…" })}`}
                </span>
              </div>
              {g.role === "main_admin" ? (
                <span className={styles.muted}>{t("mainAdminNote")}</span>
              ) : (
                <div className={styles.actions}>
                  <AdminForm
                    action={revokeRoleAction}
                    messages="RolesAdmin"
                    submit={t("revoke")}
                    variant="danger"
                    inline
                  >
                    <input type="hidden" name="id" value={g.id} />
                  </AdminForm>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
