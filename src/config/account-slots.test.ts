import { describe, expect, it } from "vitest";

import {
  defaultStorageKey,
  freeSlot,
  hasSlotCookies,
  parseDeviceAccounts,
  parseSlot,
  serializeDeviceAccounts,
  slotStorageKey,
} from "./account-slots";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("miejsca na konta", () => {
  it("nazwy sesji: miejsce 0 jak domyślnie w Supabase, pozostałe własne", () => {
    expect(defaultStorageKey("https://abcd.supabase.co")).toBe("sb-abcd-auth-token");
    expect(slotStorageKey("http://127.0.0.1:54321", 0)).toBe("sb-127-auth-token");
    expect(slotStorageKey("https://abcd.supabase.co", 3)).toBe("sb-account-3");
  });

  it("rozpoznaje sesję podzieloną na części", () => {
    expect(hasSlotCookies(["x", "sb-account-2.0", "sb-account-2.1"], "sb-account-2")).toBe(true);
    expect(hasSlotCookies(["sb-account-20"], "sb-account-2")).toBe(false);
  });

  it("numer miejsca spoza zakresu to 0", () => {
    expect(parseSlot("3")).toBe(3);
    expect(parseSlot("7")).toBe(0);
    expect(parseSlot("x")).toBe(0);
    expect(parseSlot(undefined)).toBe(0);
  });

  it("lista kont: pomija błędne wpisy i powtórzenia", () => {
    const raw = JSON.stringify([
      { s: 0, p: A },
      { s: 0, p: B },
      { s: 1, p: A },
      { s: 9, p: B },
      { s: 2, p: "nie-uuid" },
      { s: 1, p: B },
    ]);
    expect(parseDeviceAccounts(raw)).toEqual([
      { slot: 0, profileId: A },
      { slot: 1, profileId: B },
    ]);
    expect(parseDeviceAccounts("{zly json")).toEqual([]);
    const list = [{ slot: 2, profileId: A }];
    expect(parseDeviceAccounts(serializeDeviceAccounts(list))).toEqual(list);
  });

  it("wolne miejsce pomija zajęte z listy i z ciasteczek", () => {
    expect(freeSlot([{ slot: 0, profileId: A }], (s) => s === 1)).toBe(2);
    expect(
      freeSlot(
        [0, 1, 2, 3, 4].map((slot) => ({ slot, profileId: `${slot}` })),
        () => false,
      ),
    ).toBeNull();
  });
});
