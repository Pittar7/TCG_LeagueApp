import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { ClearDatabase } from "@/components/CardRules/ClearDatabase";
import { RevokeButton } from "@/components/CardRules/RevokeButton";
import { formatValue } from "@/components/CardImport/formatValue";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { isAllowed } from "@/server/admin-access";
import { listActiveRulesDetailed } from "@/server/card-rules/service";
import styles from "./page.module.css";

const GAME_SLUG = "eoa";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardRules");
  return { title: t("title") };
}

export default async function CardRulesPage() {
  const t = await getTranslations("CardRules");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p className={styles.muted}>{t("loading")}</p>}>
        <RulesContent />
      </Suspense>
    </>
  );
}

function slugOf(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function RulesContent() {
  await connection();
  const t = await getTranslations("CardRules");
  const g = await getTranslations("Games");
  const i = await getTranslations("CardImport");
  const format = await getFormatter();
  if (!(await isAllowed("cards.manage"))) return <NoAccess />;

  const rules = await listActiveRulesDetailed(getDb(), GAME_SLUG);
  const labels = { yes: i("yes"), no: i("no"), empty: i("empty") };
  const fieldName = (key: string) => {
    const k = `${GAME_SLUG}.fields.${key}` as "eoa.fields.cost";
    return g.has(k) ? g(k) : key;
  };
  const groups = [
    { kind: "card_field", title: t("groups.card_field") },
    { kind: "hide_card", title: t("groups.hide_card") },
    { kind: "skip_set", title: t("groups.skip_set") },
  ] as const;

  return (
    <div className={styles.screen}>
      {groups.map((group) => {
        const list = rules.filter((r) => r.kind === group.kind);
        return (
          <section
            key={group.kind}
            className={styles.group}
            aria-labelledby={`rules-${group.kind}`}
          >
            <h2 id={`rules-${group.kind}`} className={styles.groupTitle}>
              {group.title} <span className={styles.count}>({list.length})</span>
            </h2>
            {list.length === 0 ? (
              <p className={styles.muted}>{t("empty")}</p>
            ) : (
              <ul className={styles.list}>
                {list.map((rule) => (
                  <li key={rule.id} className={styles.rule}>
                    <div className={styles.ruleText}>
                      <p className={styles.target}>
                        {rule.kind === "skip_set" ? (
                          rule.target
                        ) : (
                          <Link href={`/cards/database/${slugOf(rule.target)}`}>{rule.target}</Link>
                        )}
                        {rule.field && (
                          <>
                            {" · "}
                            {fieldName(rule.field)}:{" "}
                            <strong>{formatValue(rule.value, labels)}</strong>
                          </>
                        )}
                      </p>
                      <p className={styles.meta}>
                        {t("meta", {
                          reason: rule.reason,
                          date: format.dateTime(rule.createdAt, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }),
                        })}
                      </p>
                    </div>
                    <RevokeButton ruleId={rule.id} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <ClearDatabase gameName={getGame(GAME_SLUG).name} />
    </div>
  );
}
