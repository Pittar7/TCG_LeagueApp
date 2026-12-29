import { describe, expect, it } from "vitest";
import { canChooseStarter, canSubmit, entriesOpen, entryView, normalizeOfficialId } from "./rules";

describe("zgłoszenia: zasady", () => {
  it("zgłoszenia w zapisach i w trakcie sezonu", () => {
    expect(entriesOpen("registration")).toBe(true);
    expect(entriesOpen("active")).toBe(true);
    expect(entriesOpen("draft")).toBe(false);
    expect(entriesOpen("finished")).toBe(false);
  });

  it("ponowne zgłoszenie po wycofaniu albo odrzuceniu", () => {
    expect(canSubmit(null)).toBe(true);
    expect(canSubmit({ status: "withdrawn" })).toBe(true);
    expect(canSubmit({ status: "rejected" })).toBe(true);
    expect(canSubmit({ status: "pending" })).toBe(false);
    expect(canSubmit({ status: "approved" })).toBe(false);
  });

  it("widok zgłoszenia dla gracza", () => {
    const e = (
      level: "spectator" | "candidate" | "player",
      status: "pending" | "approved" | "rejected" | "withdrawn",
      starterStatus: "none" | "pending" | "approved" | "returned" = "none",
    ) => ({ level, status, starterStatus });
    expect(entryView(null)).toBe("none");
    expect(entryView(e("candidate", "pending", "pending"))).toBe("pending");
    expect(entryView(e("candidate", "approved"))).toBe("choose-starter");
    expect(entryView(e("candidate", "approved", "returned"))).toBe("choose-starter");
    expect(entryView(e("candidate", "approved", "pending"))).toBe("starter-pending");
    expect(entryView(e("player", "approved", "approved"))).toBe("player");
    expect(entryView(e("spectator", "approved"))).toBe("spectator");
    expect(entryView(e("candidate", "rejected"))).toBe("rejected");
    expect(canChooseStarter(e("candidate", "approved", "returned"))).toBe(true);
    expect(canChooseStarter(e("candidate", "pending"))).toBe(false);
  });

  it("ID z oficjalnej aplikacji", () => {
    expect(normalizeOfficialId("  AB-123 ")).toBe("AB-123");
    expect(normalizeOfficialId("   ")).toBeNull();
    expect(normalizeOfficialId("x".repeat(41))).toBeNull();
  });
});
