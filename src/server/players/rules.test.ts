import { describe, expect, it } from "vitest";

import { cleanNickname, matchesPlayer, parseTab, type PlayerSummary } from "./rules";

const base: PlayerSummary = {
  nickname: "Ola",
  noAccount: false,
  officialIds: ["AB-123"],
  entries: [
    { seasonId: "s1", level: "player", status: "approved" },
    { seasonId: "s2", level: "spectator", status: "approved" },
    { seasonId: "s3", level: "candidate", status: "withdrawn" },
  ],
};

describe("matchesPlayer", () => {
  it("szuka po nicku i ID bez względu na wielkość liter", () => {
    expect(matchesPlayer(base, { tab: "all", query: "ol", seasonId: null })).toBe(true);
    expect(matchesPlayer(base, { tab: "all", query: "ab-1", seasonId: null })).toBe(true);
    expect(matchesPlayer(base, { tab: "all", query: "zz", seasonId: null })).toBe(false);
  });

  it("poziom liczy się z wybranego sezonu, bez wycofanych zgłoszeń", () => {
    expect(matchesPlayer(base, { tab: "player", query: "", seasonId: null })).toBe(true);
    expect(matchesPlayer(base, { tab: "player", query: "", seasonId: "s2" })).toBe(false);
    expect(matchesPlayer(base, { tab: "spectator", query: "", seasonId: "s2" })).toBe(true);
    expect(matchesPlayer(base, { tab: "candidate", query: "", seasonId: null })).toBe(false);
    expect(matchesPlayer(base, { tab: "all", query: "", seasonId: "s3" })).toBe(false);
  });

  it("zakładka „bez konta”", () => {
    expect(matchesPlayer(base, { tab: "no-account", query: "", seasonId: null })).toBe(false);
    expect(
      matchesPlayer({ ...base, noAccount: true }, { tab: "no-account", query: "", seasonId: null }),
    ).toBe(true);
  });
});

describe("pola", () => {
  it("nick i zakładka", () => {
    expect(cleanNickname("  Jan   Kowal ")).toBe("Jan Kowal");
    expect(cleanNickname("J")).toBeNull();
    expect(parseTab("spectator")).toBe("spectator");
    expect(parseTab("x")).toBe("all");
  });
});
