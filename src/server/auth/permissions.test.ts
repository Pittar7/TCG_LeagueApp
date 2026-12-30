import { describe, expect, it } from "vitest";
import {
  activeGrants,
  can,
  isGrantActive,
  shopsFor,
  warsawToday,
  type CurrentUser,
  type RoleGrant,
} from "./permissions";

const grant = (over: Partial<RoleGrant>): RoleGrant => ({
  role: "helper",
  shopId: "shop-1",
  gameId: null,
  validFrom: null,
  validTo: null,
  revokedAt: null,
  ...over,
});

const user = (grants: RoleGrant[]): CurrentUser => ({
  profileId: "p1",
  nickname: "Test",
  isTestAccount: true,
  grants,
});

const TODAY = "2027-01-10";

describe("warsawToday", () => {
  it("liczy datę w strefie Europe/Warsaw", () => {
    // 23:30 UTC 31 grudnia to już 1 stycznia w Polsce.
    expect(warsawToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(warsawToday(new Date("2027-07-01T21:59:00Z"))).toBe("2027-07-01");
  });
});

describe("isGrantActive", () => {
  it("rola bez dat działa zawsze, odebrana nigdy", () => {
    expect(isGrantActive(grant({}), TODAY)).toBe(true);
    expect(isGrantActive(grant({ revokedAt: new Date() }), TODAY)).toBe(false);
  });

  it("okres od–do obejmuje oba dni", () => {
    const g = grant({ validFrom: "2027-01-10", validTo: "2027-01-11" });
    expect(isGrantActive(g, "2027-01-09")).toBe(false);
    expect(isGrantActive(g, "2027-01-10")).toBe(true);
    expect(isGrantActive(g, "2027-01-11")).toBe(true);
    expect(isGrantActive(g, "2027-01-12")).toBe(false);
  });
});

describe("can", () => {
  it("gość i gracz bez ról nie mają dostępu do niczego", () => {
    expect(can(null, "admin.panel", TODAY)).toBe(false);
    expect(can(user([]), "admin.panel", TODAY)).toBe(false);
  });

  it("admin główny może wszystko", () => {
    const u = user([grant({ role: "main_admin", shopId: null })]);
    expect(can(u, "admin.panel", TODAY)).toBe(true);
    expect(can(u, "cards.manage", TODAY)).toBe(true);
    expect(can(u, "cards.delete", TODAY)).toBe(true);
    expect(can(u, "admin.panel", TODAY, { shopId: "inny" })).toBe(true);
  });

  it("organizator i pomocniczy wchodzą do Panelu, ale nie zarządzają Bazą kart", () => {
    for (const role of ["organizer", "helper"] as const) {
      const u = user([grant({ role })]);
      expect(can(u, "admin.panel", TODAY)).toBe(true);
      expect(can(u, "cards.manage", TODAY)).toBe(false);
      expect(can(u, "cards.delete", TODAY)).toBe(false);
    }
  });

  it("rola wygasła albo odebrana nie daje dostępu", () => {
    expect(can(user([grant({ validTo: "2027-01-09" })]), "admin.panel", TODAY)).toBe(false);
    expect(
      can(
        user([grant({ role: "main_admin", shopId: null, revokedAt: new Date() })]),
        "cards.manage",
        TODAY,
      ),
    ).toBe(false);
  });

  it("rola w sklepie i grze działa tylko w nich", () => {
    const u = user([grant({ role: "organizer", shopId: "shop-1", gameId: "eoa" })]);
    expect(can(u, "admin.panel", TODAY, { shopId: "shop-1", gameId: "eoa" })).toBe(true);
    expect(can(u, "admin.panel", TODAY, { shopId: "shop-2" })).toBe(false);
    expect(can(u, "admin.panel", TODAY, { shopId: "shop-1", gameId: "inna" })).toBe(false);
  });

  it("activeGrants pomija nieaktywne role", () => {
    const u = user([grant({}), grant({ validFrom: "2027-02-01" })]);
    expect(activeGrants(u, TODAY)).toHaveLength(1);
  });
});

describe("talie startowe", () => {
  it("oficjalne tylko admin główny, gotowe talie także organizator i pomocniczy w swoim sklepie", () => {
    const admin = user([grant({ role: "main_admin", shopId: null })]);
    const organizer = user([grant({ role: "organizer", shopId: "shop-1" })]);
    expect(can(admin, "starters.official", TODAY)).toBe(true);
    expect(can(organizer, "starters.official", TODAY)).toBe(false);
    expect(can(organizer, "starters.custom", TODAY, { shopId: "shop-1" })).toBe(true);
    expect(can(organizer, "starters.custom", TODAY, { shopId: "shop-2" })).toBe(false);
    expect(can(user([]), "starters.custom", TODAY)).toBe(false);
  });

  it("shopsFor: wszystkie sklepy dla admina głównego, swoje dla pozostałych", () => {
    expect(
      shopsFor(user([grant({ role: "main_admin", shopId: null })]), "starters.custom", TODAY),
    ).toBe("all");
    expect(
      shopsFor(
        user([grant({ role: "helper", shopId: "a" }), grant({ role: "organizer", shopId: "a" })]),
        "starters.custom",
        TODAY,
      ),
    ).toEqual(["a"]);
    expect(shopsFor(null, "starters.custom", TODAY)).toEqual([]);
  });
});

describe("sezony", () => {
  it("admin główny i organizator swojego sklepu, pomocniczy nie", () => {
    expect(
      can(user([grant({ role: "organizer", shopId: "a" })]), "seasons.manage", TODAY, {
        shopId: "a",
      }),
    ).toBe(true);
    expect(
      can(user([grant({ role: "organizer", shopId: "a" })]), "seasons.manage", TODAY, {
        shopId: "b",
      }),
    ).toBe(false);
    expect(
      can(user([grant({ role: "helper", shopId: "a" })]), "seasons.manage", TODAY, { shopId: "a" }),
    ).toBe(false);
  });
});

describe("zgłoszenia", () => {
  it("graczy zatwierdza admin główny i organizator, talie także pomocniczy", () => {
    const helper = user([grant({ role: "helper", shopId: "a" })]);
    const organizer = user([grant({ role: "organizer", shopId: "a" })]);
    expect(can(helper, "entries.approve", TODAY, { shopId: "a" })).toBe(false);
    expect(can(helper, "entries.starter", TODAY, { shopId: "a" })).toBe(true);
    expect(can(organizer, "entries.approve", TODAY, { shopId: "a" })).toBe(true);
    expect(can(organizer, "shop.manage", TODAY, { shopId: "a" })).toBe(true);
    expect(can(helper, "shop.manage", TODAY, { shopId: "a" })).toBe(false);
  });
});

describe("ligi, sklepy, role", () => {
  it("organizator: ligi swojego sklepu; sklepy i role tylko admin główny", () => {
    const organizer = user([grant({ role: "organizer", shopId: "a" })]);
    const admin = user([grant({ role: "main_admin", shopId: null })]);
    expect(can(organizer, "leagues.manage", TODAY, { shopId: "a" })).toBe(true);
    expect(can(organizer, "leagues.manage", TODAY, { shopId: "b" })).toBe(false);
    expect(can(organizer, "players.manage", TODAY, { shopId: "a" })).toBe(true);
    expect(can(organizer, "players.manage", TODAY, { shopId: "b" })).toBe(false);
    expect(can(organizer, "shops.create", TODAY)).toBe(false);
    expect(can(organizer, "tournaments.manage", TODAY, { shopId: "a" })).toBe(true);
    expect(can(organizer, "boosters.enter", TODAY, { shopId: "a" })).toBe(true);
    expect(can(organizer, "boosters.grant", TODAY, { shopId: "a" })).toBe(true);
    expect(
      can(user([grant({ role: "helper", shopId: "a" })]), "boosters.grant", TODAY, { shopId: "a" }),
    ).toBe(false);
    expect(
      can(user([grant({ role: "helper", shopId: "a" })]), "boosters.enter", TODAY, { shopId: "a" }),
    ).toBe(false);
    expect(
      can(user([grant({ role: "helper", shopId: "a" })]), "tournaments.manage", TODAY, {
        shopId: "a",
      }),
    ).toBe(false);
    expect(
      can(user([grant({ role: "helper", shopId: "a" })]), "boosters.approve", TODAY, {
        shopId: "a",
      }),
    ).toBe(true);
    expect(
      can(user([grant({ role: "helper", shopId: "a" })]), "boosters.witness", TODAY, {
        shopId: "a",
      }),
    ).toBe(true);
    expect(can(organizer, "roles.manage", TODAY)).toBe(false);
    expect(can(admin, "shops.create", TODAY)).toBe(true);
    expect(can(admin, "roles.manage", TODAY)).toBe(true);
  });
});
