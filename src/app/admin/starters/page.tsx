import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import { allowedShops, isAllowed } from "@/server/admin-access";
import { listStarters, type StarterSummary } from "@/server/starters/service";
import styles from "./page.module.css";

const GAME_SLUG = "eoa";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Starters");
  return { title: t("title") };
}

export default async function StartersPage() {
  const t = await getTranslations("Starters");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p className={styles.muted}>{t("loading")}</p>}>
        <StartersContent />
      </Suspense>
    </>
  );
}

async function StartersContent() {
  const t = await getTranslations("Starters");
  const [official, shops] = await Promise.all([
    isAllowed("starters.official"),
    allowedShops("starters.custom"),
  ]);
  const canCustom = shops === "all" || shops.length > 0;
  if (!official && !canCustom) return <NoAccess />;

  const all = await listStarters(getDb(), GAME_SLUG);
  const size = getGame(GAME_SLUG).starterSize;
  const officialList = all.filter((s) => s.kind === "official");
  const customList = all.filter(
    (s) => s.kind === "custom" && (shops === "all" || shops.includes(s.shopId ?? "")),
  );

  return (
    <div className={styles.screen}>
      <StarterSection
        title={t("officialTitle")}
        text={t("officialText")}
        list={officialList}
        size={size}
        addHref={official ? "/admin/starters/new?kind=official" : undefined}
        addLabel={t("addOfficial")}
        readOnly={!official}
      />
      {canCustom && (
        <StarterSection
          title={t("customTitle")}
          text={t("customText")}
          list={customList}
          size={size}
          addHref="/admin/starters/new?kind=custom"
          addLabel={t("addCustom")}
          showShop
        />
      )}
    </div>
  );
}

async function StarterSection(props: {
  title: string;
  text: string;
  list: StarterSummary[];
  size: number;
  addHref?: string;
  addLabel: string;
  readOnly?: boolean;
  showShop?: boolean;
}) {
  const t = await getTranslations("Starters");
  const active = props.list.filter((s) => !s.archivedAt);
  const archived = props.list.filter((s) => s.archivedAt);

  const renderList = (list: StarterSummary[]) => (
    <ul className={styles.list}>
      {list.map((s) => (
        <li key={s.id} className={styles.item}>
          <Link href={`/admin/starters/${s.id}`} className={styles.name}>
            {s.name}
          </Link>
          <span className={styles.meta}>
            {t("cardsCount", { total: s.total, distinct: s.distinct })}
            {props.showShop && s.shopName && ` · ${s.shopName}`}
          </span>
          {s.total !== props.size && (
            <span className={styles.warning}>{t("sizeWarning", { size: props.size })}</span>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <section className={styles.section} aria-label={props.title}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>{props.title}</h2>
        {props.addHref && (
          <Link href={props.addHref} className={styles.add}>
            {props.addLabel}
          </Link>
        )}
      </div>
      <p className={styles.muted}>
        {props.text}
        {props.readOnly && ` ${t("readOnly")}`}
      </p>
      {active.length === 0 ? <p className={styles.muted}>{t("empty")}</p> : renderList(active)}
      {archived.length > 0 && (
        <details className={styles.archived}>
          <summary>{t("archived", { count: archived.length })}</summary>
          {renderList(archived)}
        </details>
      )}
    </section>
  );
}
