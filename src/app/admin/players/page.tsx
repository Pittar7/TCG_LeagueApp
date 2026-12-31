import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { BackLink } from "@/components/BackLink/BackLink";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { AddToSeasonFields, type SeasonOption } from "@/components/Players/AddToSeasonFields";
import { getDb } from "@/db";
import { allowedShops, isAllowed } from "@/server/admin-access";
import { seasonStarterOptions } from "@/server/entries/service";
import {
  PLAYER_TABS,
  activeEntries,
  matchesPlayer,
  parseTab,
  type PlayerTab,
} from "@/server/players/rules";
import {
  listPlayers,
  openSeasons,
  shopSeasons,
  type PlayerListItem,
} from "@/server/players/service";
import { listGames, listShopsAdmin } from "@/server/structure/service";
import { grantBoostersAction, revokeGrantAction } from "@/app/cards/boosters/extras-actions";
import { activeGrants, type GrantView } from "@/server/boosters/extras";
import {
  addToSeasonAction,
  adminGameIdsAction,
  adminNicknameAction,
  revokeLinkAction,
  createPlayerAction,
  updatePlayerAction,
} from "./actions";
import { getCurrentUser } from "@/server/auth/current-user";
import { linksFor, samePersonIds, type LinkedAccount } from "@/server/accounts/links";
import { claimCodeStates, type ClaimCodeState } from "@/server/accounts/claim";
import { ClaimCodePanel } from "@/components/ClaimCode/ClaimCodePanel";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("PlayersAdmin");
  return { title: t("title") };
}

export default async function PlayersAdminPage({ searchParams }: PageProps<"/admin/players">) {
  const t = await getTranslations("PlayersAdmin");
  const nav = await getTranslations("Nav");
  return (
    <>
      <BackLink href="/admin" overHeader>
        {nav("admin")}
      </BackLink>
      <PageHeader title={t("title")} lead={t("lead")} />
      <Suspense fallback={<p>{t("loading")}</p>}>
        <PlayersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function PlayersContent({ searchParams }: Pick<PageProps<"/admin/players">, "searchParams">) {
  const t = await getTranslations("PlayersAdmin");
  const shops = await allowedShops("players.manage");
  const me = (await getCurrentUser())?.profileId;
  // Własne konto i konta powiązane: bez poprawek w Panelu (12.63)
  const mine = me ? await samePersonIds(getDb(), me) : [];
  const seesLinks = await isAllowed("links.manage");
  const enterShops = await allowedShops("boosters.enter");
  const grantShops = await allowedShops("boosters.grant");
  if (shops !== "all" && shops.length === 0) return <NoAccess />;

  const params = await searchParams;
  const tab = parseTab(one(params.tab));
  const query = (one(params.q) ?? "").slice(0, 60);
  const db = getDb();
  const [players, seasonsForFilter, open, allShops, games] = await Promise.all([
    listPlayers(db, shops),
    shopSeasons(db, shops),
    openSeasons(db, shops),
    listShopsAdmin(db),
    listGames(db),
  ]);
  const seasonParam = one(params.season) ?? "";
  const seasonId = seasonsForFilter.some((s) => s.id === seasonParam) ? seasonParam : null;
  const myShops = allShops.filter((s) => shops === "all" || shops.includes(s.id));

  const grants = await activeGrants(
    db,
    players.flatMap((p) => p.entries.map((e) => e.id)),
  );
  // Stan kodów do przejęcia profilu (12.64)
  const claims = await claimCodeStates(
    db,
    players.filter((p) => p.noAccount).map((p) => p.id),
  );
  const format = await getFormatter();
  const claimStatus = (state: ClaimCodeState | undefined) => {
    if (!state) return null;
    const date = format.dateTime(state.expiresAt, {
      day: "numeric",
      month: "long",
      timeZone: "Europe/Warsaw",
    });
    if (state.active) return t("claimActive", { date });
    return state.usedAt ? t("claimUsed") : t("claimExpired");
  };
  // Konta powiązane widzi tylko admin główny (12.63)
  const links = seesLinks
    ? await linksFor(
        db,
        players.map((p) => p.id),
      )
    : new Map();

  // Talie startowe sezonów otwartych na dodawanie graczy
  const startersBySeason = new Map(
    await Promise.all(open.map(async (s) => [s.id, await seasonStarterOptions(db, s.id)] as const)),
  );

  const summary = (p: PlayerListItem) => ({
    nickname: p.nickname,
    noAccount: p.noAccount,
    officialIds: p.officialIds.map((o) => o.officialId),
    entries: p.entries,
  });
  const counts = Object.fromEntries(
    PLAYER_TABS.map((key) => [
      key,
      players.filter((p) => matchesPlayer(summary(p), { tab: key, query, seasonId })).length,
    ]),
  ) as Record<PlayerTab, number>;
  const visible = players.filter((p) => matchesPlayer(summary(p), { tab, query, seasonId }));

  const href = (next: PlayerTab) => {
    const sp = new URLSearchParams();
    if (next !== "all") sp.set("tab", next);
    if (query) sp.set("q", query);
    if (seasonId) sp.set("season", seasonId);
    const qs = sp.toString();
    return qs ? `/admin/players?${qs}` : "/admin/players";
  };

  return (
    <div className={styles.screen}>
      <details className={styles.card}>
        <summary className={styles.summary}>{t("newTitle")}</summary>
        <p className={f.hint}>{t("newHint")}</p>
        <AdminForm
          action={createPlayerAction}
          messages="PlayersAdmin"
          submit={t("create")}
          resetOnDone
        >
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("nickname")}</span>
              <input
                name="nickname"
                required
                minLength={2}
                maxLength={32}
                className={f.input}
                autoComplete="off"
              />
            </label>
            <label className={f.field}>
              <span>{t("shop")}</span>
              <select name="shopId" required className={f.input}>
                {myShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("game")}</span>
              <select name="gameId" required className={f.input}>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={f.field}>
              <span>{t("officialId")}</span>
              <input
                name="officialId"
                required
                maxLength={40}
                className={f.input}
                autoComplete="off"
              />
            </label>
            <label className={f.field}>
              <span>{t("officialNick")}</span>
              <input name="officialNick" maxLength={40} className={f.input} autoComplete="off" />
            </label>
          </div>
        </AdminForm>
      </details>

      <nav aria-label={t("tabsLabel")} className={styles.tabs}>
        {PLAYER_TABS.map((key) => (
          <Link
            key={key}
            href={href(key)}
            className={`${styles.tab} ${key === tab ? styles.tabActive : ""}`}
            aria-current={key === tab ? "page" : undefined}
          >
            {t(`tabs.${key}`)} <span className={styles.count}>{counts[key]}</span>
          </Link>
        ))}
      </nav>

      <form method="get" action="/admin/players" className={styles.filters}>
        {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
        <label className={f.field}>
          <span>{t("search")}</span>
          <input
            type="search"
            name="q"
            defaultValue={query}
            className={f.input}
            placeholder={t("searchPlaceholder")}
          />
        </label>
        <label className={f.field}>
          <span>{t("seasonFilter")}</span>
          <select name="season" defaultValue={seasonId ?? ""} className={f.input}>
            <option value="">{t("allSeasons")}</option>
            {seasonsForFilter.map((s) => (
              <option key={s.id} value={s.id}>
                {s.leagueName}: {s.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={styles.filterButton}>
          {t("filter")}
        </button>
      </form>

      {visible.length === 0 ? (
        <p className={styles.muted}>{players.length === 0 ? t("none") : t("noMatches")}</p>
      ) : (
        <ul className={styles.list}>
          {visible.map((p) => {
            const entries = seasonId ? activeEntries(p.entries, seasonId) : p.entries;
            const canManage =
              p.noAccount &&
              p.managedByShopId !== null &&
              (shops === "all" || shops.includes(p.managedByShopId));
            const addOptions: SeasonOption[] = open
              .filter((s) => s.shopId === p.managedByShopId)
              .filter(
                (s) =>
                  !p.entries.some(
                    (e) =>
                      e.seasonId === s.id && (e.status === "approved" || e.status === "pending"),
                  ),
              )
              .map((s) => ({
                id: s.id,
                label: `${s.leagueName}: ${s.name}`,
                starters: startersBySeason.get(s.id) ?? [],
                needsOfficialId: !p.officialIds.some((o) => o.gameId === s.gameId),
              }));
            const firstId = p.officialIds[0];
            // Gracz z kontem: gry z lig sklepów, w których admin ma uprawnienie (nie on sam)
            const accountGames =
              p.noAccount || mine.includes(p.id)
                ? []
                : [
                    ...new Map(
                      p.entries
                        .filter((e) => e.status === "approved" || e.status === "pending")
                        .filter((e) => shops === "all" || shops.includes(e.shopId))
                        .map((e) => [e.gameId, e.gameName] as const),
                    ),
                  ];
            return (
              <li key={p.id} className={styles.item}>
                <div className={styles.who}>
                  <strong className={styles.name}>{p.nickname}</strong>
                  {p.noAccount && <span className={styles.noAccount}>{t("noAccount")}</span>}
                  <span className={styles.muted}>
                    {p.officialIds.length === 0
                      ? t("noOfficialId")
                      : p.officialIds
                          .map(
                            (o) =>
                              `${o.gameName}: ${o.officialId}${o.officialNick ? ` (${o.officialNick})` : ""}`,
                          )
                          .join(" · ")}
                  </span>
                </div>

                {entries.length === 0 ? (
                  <p className={styles.muted}>{t("noEntries")}</p>
                ) : (
                  <ul className={styles.entries}>
                    {entries.map((e) => (
                      <li key={e.id} className={styles.entry}>
                        {e.level === "player" &&
                          e.status === "approved" &&
                          (e.seasonStatus === "registration" || e.seasonStatus === "active") &&
                          (enterShops === "all" || enterShops.includes(e.shopId)) && (
                            <Link
                              href={`/admin/boosters/new?entry=${e.id}`}
                              className={styles.addBooster}
                            >
                              {t("addBooster")}
                            </Link>
                          )}
                        <span className={`${styles.level} ${styles[`level-${e.level}`]}`}>
                          {t(`levels.${e.level}`)}
                        </span>
                        <span>
                          {e.leagueName}: {e.seasonName}
                          {e.starterName && ` · ${e.starterName}`}
                          {e.status !== "approved" && ` · ${t(`statuses.${e.status}`)}`}
                          {e.addedBy && ` · ${t("addedBy", { nick: e.addedBy })}`}
                        </span>
                        {e.level === "player" &&
                          e.status === "approved" &&
                          (e.seasonStatus === "registration" || e.seasonStatus === "active") &&
                          (grantShops === "all" || grantShops.includes(e.shopId)) && (
                            <ExtraBoosters
                              entryId={e.id}
                              grants={grants.filter((g) => g.entryId === e.id)}
                            />
                          )}
                      </li>
                    ))}
                  </ul>
                )}

                {(links.get(p.id)?.length ?? 0) > 0 && <LinkedAccounts links={links.get(p.id)!} />}

                {accountGames.length > 0 && (
                  <AccountPlayerActions
                    profileId={p.id}
                    games={accountGames}
                    officialIds={p.officialIds}
                    nicknameRequired={p.nicknameChangeRequired}
                  />
                )}

                {canManage && (
                  <div className={styles.actions}>
                    <details className={styles.action}>
                      <summary className={styles.actionSummary}>{t("claimCode")}</summary>
                      <p className={styles.muted}>{t("claimCodeHint")}</p>
                      <ClaimCodePanel profileId={p.id} status={claimStatus(claims.get(p.id))} />
                    </details>
                    <details className={styles.action}>
                      <summary className={styles.actionSummary}>{t("addToSeason")}</summary>
                      {addOptions.length === 0 ? (
                        <p className={styles.muted}>{t("noOpenSeasons")}</p>
                      ) : (
                        <AdminForm
                          action={addToSeasonAction}
                          messages="PlayersAdmin"
                          submit={t("add")}
                        >
                          <AddToSeasonFields profileId={p.id} seasons={addOptions} />
                          <p className={f.hint}>{t("addHint")}</p>
                        </AdminForm>
                      )}
                    </details>
                    <details className={styles.action}>
                      <summary className={styles.actionSummary}>{t("edit")}</summary>
                      <AdminForm
                        action={updatePlayerAction}
                        messages="PlayersAdmin"
                        submit={t("save")}
                        variant="secondary"
                      >
                        <input type="hidden" name="profileId" value={p.id} />
                        <div className={f.grid}>
                          <label className={f.field}>
                            <span>{t("nickname")}</span>
                            <input
                              name="nickname"
                              defaultValue={p.nickname}
                              required
                              minLength={2}
                              maxLength={32}
                              className={f.input}
                            />
                          </label>
                          {firstId && (
                            <>
                              <input type="hidden" name="gameId" value={firstId.gameId} />
                              <label className={f.field}>
                                <span>
                                  {t("officialId")} ({firstId.gameName})
                                </span>
                                <input
                                  name="officialId"
                                  defaultValue={firstId.officialId}
                                  required
                                  maxLength={40}
                                  className={f.input}
                                />
                              </label>
                              <label className={f.field}>
                                <span>{t("officialNick")}</span>
                                <input
                                  name="officialNick"
                                  defaultValue={firstId.officialNick ?? ""}
                                  maxLength={40}
                                  className={f.input}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      </AdminForm>
                    </details>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Konta powiązane gracza i rozłączanie z powodem (tylko admin główny, 12.63). */
async function LinkedAccounts({ links }: { links: LinkedAccount[] }) {
  const t = await getTranslations("PlayersAdmin");
  return (
    <div className={styles.actions}>
      <p className={styles.muted}>
        {t("linkedAccounts", { nicknames: links.map((l) => l.nickname).join(", ") })}
      </p>
      {links.map((l) => (
        <details key={l.linkId} className={styles.action}>
          <summary className={styles.actionSummary}>
            {t("unlink", { nickname: l.nickname })}
          </summary>
          <AdminForm
            action={revokeLinkAction}
            messages="PlayersAdmin"
            submit={t("unlinkSubmit")}
            variant="danger"
          >
            <input type="hidden" name="linkId" value={l.linkId} />
            <label className={f.field}>
              <span>{t("reason")}</span>
              <input name="reason" required minLength={3} maxLength={500} className={f.input} />
            </label>
            <p className={f.hint}>{t("unlinkHint")}</p>
          </AdminForm>
        </details>
      ))}
    </div>
  );
}

/**
 * Gracz z kontem (10.6): poprawka ID z oficjalnej aplikacji i wymuszenie zmiany nicku,
 * zawsze z powodem w logu. Admin główny i organizator w swoim sklepie.
 */
async function AccountPlayerActions({
  profileId,
  games,
  officialIds,
  nicknameRequired,
}: {
  profileId: string;
  games: (readonly [string, string])[];
  officialIds: PlayerListItem["officialIds"];
  nicknameRequired: boolean;
}) {
  const t = await getTranslations("PlayersAdmin");
  return (
    <div className={styles.actions}>
      {games.map(([gameId, gameName]) => {
        const current = officialIds.find((o) => o.gameId === gameId);
        return (
          <details key={gameId} className={styles.action}>
            <summary className={styles.actionSummary}>
              {t("fixOfficialId", { game: gameName })}
            </summary>
            <AdminForm action={adminGameIdsAction} messages="PlayersAdmin" submit={t("save")}>
              <input type="hidden" name="profileId" value={profileId} />
              <input type="hidden" name="gameId" value={gameId} />
              <div className={f.grid}>
                <label className={f.field}>
                  <span>{t("officialId")}</span>
                  <input
                    name="officialId"
                    defaultValue={current?.officialId ?? ""}
                    required
                    maxLength={40}
                    className={f.input}
                  />
                </label>
                <label className={f.field}>
                  <span>{t("officialNick")}</span>
                  <input
                    name="officialNick"
                    defaultValue={current?.officialNick ?? ""}
                    maxLength={40}
                    className={f.input}
                  />
                </label>
              </div>
              <label className={f.field}>
                <span>{t("reason")}</span>
                <input name="reason" required minLength={3} maxLength={500} className={f.input} />
              </label>
              <p className={f.hint}>{t("fixOfficialIdHint")}</p>
            </AdminForm>
          </details>
        );
      })}
      <details className={styles.action}>
        <summary className={styles.actionSummary}>
          {nicknameRequired ? t("nicknameRequiredOn") : t("requireNickname")}
        </summary>
        <AdminForm
          action={adminNicknameAction}
          messages="PlayersAdmin"
          submit={nicknameRequired ? t("cancelNicknameRequire") : t("requireNicknameSubmit")}
          variant={nicknameRequired ? "secondary" : "primary"}
        >
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="required" value={nicknameRequired ? "false" : "true"} />
          <label className={f.field}>
            <span>{t("reason")}</span>
            <input name="reason" required minLength={3} maxLength={500} className={f.input} />
          </label>
          <p className={f.hint}>{t("requireNicknameHint")}</p>
        </AdminForm>
      </details>
    </div>
  );
}

/** Dodatkowe boostery gracza w sezonie: przyznanie i cofnięcie (boosters.grant). */
async function ExtraBoosters({ entryId, grants }: { entryId: string; grants: GrantView[] }) {
  const b = await getTranslations("Boosters");
  const total = grants.reduce((sum, g) => sum + g.qty, 0);
  return (
    <details className={styles.extras}>
      <summary className={styles.actionSummary}>{b("extraTitle", { count: total })}</summary>
      {grants.length > 0 && (
        <ul className={styles.entries}>
          {grants.map((g) => (
            <li key={g.id} className={styles.grant}>
              <span>
                {b("grantLine", { qty: g.qty, source: b(`grantSources.${g.source}`) })}
                {g.note && ` „${g.note}”`}
              </span>
              <AdminForm
                action={revokeGrantAction}
                messages="BoosterExtras"
                submit={b("grantRevoke")}
                variant="secondary"
                inline
              >
                <input type="hidden" name="grantId" value={g.id} />
                <label className={f.field}>
                  <span>{b("grantRevokeNote")}</span>
                  <input name="note" required minLength={3} maxLength={500} className={f.input} />
                </label>
              </AdminForm>
            </li>
          ))}
        </ul>
      )}
      <AdminForm
        action={grantBoostersAction}
        messages="BoosterExtras"
        submit={b("grantSubmit")}
        resetOnDone
      >
        <input type="hidden" name="entryId" value={entryId} />
        <div className={f.grid}>
          <label className={f.field}>
            <span>{b("grantQty")}</span>
            <input
              type="number"
              name="qty"
              min={1}
              max={50}
              defaultValue={1}
              required
              className={f.input}
            />
          </label>
          <label className={f.field}>
            <span>{b("grantNote")}</span>
            <input
              name="note"
              required
              minLength={3}
              maxLength={500}
              className={f.input}
              placeholder={b("grantNotePlaceholder")}
            />
          </label>
        </div>
      </AdminForm>
    </details>
  );
}
