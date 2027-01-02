import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { Button } from "@/components/Button/Button";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { getDb } from "@/db";
import { isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import {
  LOG_GROUPS,
  REASON_KEYS,
  actionKey,
  activeLogFilters,
  parseLogFilters,
  type LogFilters,
} from "@/server/logs/rules";
import { logActors, logPlayerView, queryLogs, type LogRow } from "@/server/logs/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("LogsAdmin");
  return { title: t("title") };
}

/**
 * Panel → Logi (12.68, 12.70): dziennik zmian, tylko admin główny.
 * Komputer: tabela (kiedy, kto, co), szczegóły rozwijane pod wierszem, filtry w rzędzie.
 * Telefon: karteczki, filtry zwinięte pod „Filtry (n)”.
 */
export default async function AdminLogsPage({ searchParams }: PageProps<"/admin/logs">) {
  const t = await getTranslations("LogsAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Logs searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Logs({ searchParams }: Pick<PageProps<"/admin/logs">, "searchParams">) {
  const user = await getCurrentUser();
  if (!user || !(await isAllowed("logs.view"))) return <NoAccess />;
  const t = await getTranslations("LogsAdmin");
  const format = await getFormatter();
  const params = await searchParams;
  const filters = parseLogFilters(params);
  const db = getDb();
  const [result, actors] = await Promise.all([queryLogs(db, filters), logActors(db)]);
  // Wgląd w sprawy konkretnego gracza zapisujemy w logu (raz, na pierwszej stronie)
  if (result.playerId && filters.page === 1)
    await logPlayerView(db, user.profileId, result.playerId);

  const active = activeLogFilters(filters);
  const pageHref = (page: number) => {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (key !== "page" && value) q.set(key, String(value));
    }
    if (page > 1) q.set("page", String(page));
    const s = q.toString();
    return s ? `/admin/logs?${s}` : "/admin/logs";
  };

  return (
    <div className={styles.logs}>
      <details className={styles.filters} open={active > 0}>
        <summary className={styles.filtersToggle}>
          {active > 0 ? t("filtersCount", { count: active }) : t("filters")}
        </summary>
        <FilterForm filters={filters} actors={actors} />
      </details>

      {result.playerMissing && (
        <p role="status">{t("playerMissing", { nickname: filters.player ?? "" })}</p>
      )}
      {result.rows.length === 0 ? (
        <p className={styles.muted}>{active > 0 ? t("emptyFiltered") : t("empty")}</p>
      ) : (
        <ol className={styles.list}>
          {result.rows.map((row) => (
            <LogItem
              key={row.id}
              row={row}
              when={format.dateTime(row.createdAt, {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/Warsaw",
              })}
            />
          ))}
        </ol>
      )}

      {(filters.page > 1 || result.hasMore) && (
        <nav className={styles.pager} aria-label={t("pages")}>
          {filters.page > 1 && <Link href={pageHref(filters.page - 1)}>{t("newer")}</Link>}
          <span className={styles.muted}>{t("page", { page: filters.page })}</span>
          {result.hasMore && <Link href={pageHref(filters.page + 1)}>{t("older")}</Link>}
        </nav>
      )}
    </div>
  );
}

async function FilterForm({ filters, actors }: { filters: LogFilters; actors: string[] }) {
  const t = await getTranslations("LogsAdmin");
  return (
    <form method="get" action="/admin/logs" className={styles.form}>
      <div className={styles.fields}>
        <label className={f.field}>
          <span>{t("from")}</span>
          <input type="date" name="from" defaultValue={filters.from ?? ""} className={f.input} />
        </label>
        <label className={f.field}>
          <span>{t("to")}</span>
          <input type="date" name="to" defaultValue={filters.to ?? ""} className={f.input} />
        </label>
        <label className={f.field}>
          <span>{t("actor")}</span>
          <input
            name="actor"
            list="log-actors"
            defaultValue={filters.actor ?? ""}
            maxLength={32}
            className={f.input}
          />
          <datalist id="log-actors">
            {actors.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </label>
        <label className={f.field}>
          <span>{t("group")}</span>
          <select name="group" defaultValue={filters.group ?? ""} className={f.input}>
            <option value="">{t("groupAll")}</option>
            {LOG_GROUPS.map((g) => (
              <option key={g} value={g}>
                {t(`groups.${g}`)}
              </option>
            ))}
          </select>
        </label>
        <label className={f.field}>
          <span>{t("player")}</span>
          <input
            name="player"
            defaultValue={filters.player ?? ""}
            maxLength={32}
            className={f.input}
          />
        </label>
        <label className={f.field}>
          <span>{t("search")}</span>
          <input name="q" defaultValue={filters.q ?? ""} maxLength={80} className={f.input} />
        </label>
      </div>
      <p className={f.hint}>{t("playerHint")}</p>
      <div className={styles.formActions}>
        <Button type="submit" size="sm">
          {t("apply")}
        </Button>
        <Link href="/admin/logs">{t("clear")}</Link>
      </div>
    </form>
  );
}

async function LogItem({ row, when }: { row: LogRow; when: string }) {
  const t = await getTranslations("LogsAdmin");
  const key = `actions.${actionKey(row.action)}`;
  const event = t.has(key) ? t(key) : row.action;
  const role = row.role && t.has(`roles.${row.role}`) ? t(`roles.${row.role}`) : row.role;
  const reasons = row.changes.filter((c) => REASON_KEYS.includes(c.key));
  const others = row.changes.filter((c) => !REASON_KEYS.includes(c.key));

  return (
    <li className={styles.item}>
      <time className={styles.when} dateTime={row.createdAt.toISOString()}>
        {when}
      </time>
      <span className={styles.actor}>{row.actor ?? t("system")}</span>
      <div className={styles.what}>
        <p>
          <strong>{event}</strong>
          {row.target && <span className={styles.target}> · {row.target}</span>}
          {role && <span className={styles.target}> ({role})</span>}
        </p>
        {reasons.map((c) => (
          <p key={c.key} className={styles.reason}>
            {t.has(`fields.${c.key}`) ? t(`fields.${c.key}`) : c.key}: {show(c.after ?? c.before)}
          </p>
        ))}
        {others.length > 0 && (
          <details className={styles.details}>
            <summary>{t("details")}</summary>
            <dl className={styles.changes}>
              {others.map((c) => (
                <div key={c.key} className={styles.change}>
                  <dt>{t.has(`fields.${c.key}`) ? t(`fields.${c.key}`) : c.key}</dt>
                  <dd>
                    {c.before !== undefined && <del>{show(c.before)}</del>}
                    {c.before !== undefined && c.after !== undefined && " → "}
                    {c.after !== undefined && <ins>{show(c.after)}</ins>}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
    </li>
  );
}

/** Wartość z dziennika jako tekst: tak/nie, listy po przecinku, reszta zwięźle. */
function show(value: unknown): string {
  if (value === null) return "—";
  if (typeof value === "boolean") return value ? "tak" : "nie";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return value.every((v) => typeof v !== "object" || v === null)
      ? value.map(show).join(", ")
      : JSON.stringify(value);
  }
  return JSON.stringify(value);
}
