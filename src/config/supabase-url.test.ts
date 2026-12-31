import { describe, expect, it } from "vitest";

import { normalizeSupabaseUrl } from "./supabase-url";

describe("normalizeSupabaseUrl", () => {
  it("zostawia poprawny adres", () => {
    expect(normalizeSupabaseUrl("https://abc.supabase.co")).toBe("https://abc.supabase.co");
  });

  it("obcina dopiski usług i końcowe ukośniki", () => {
    for (const raw of [
      "https://abc.supabase.co/",
      "https://abc.supabase.co/rest/v1",
      "https://abc.supabase.co/rest/v1/",
      "https://abc.supabase.co/auth/v1",
      "https://abc.supabase.co/storage/v1/",
      "  https://abc.supabase.co/rest/v1  ",
    ]) {
      expect(normalizeSupabaseUrl(raw)).toBe("https://abc.supabase.co");
    }
  });

  it("pusty albo brak to brak adresu", () => {
    expect(normalizeSupabaseUrl(undefined)).toBeUndefined();
    expect(normalizeSupabaseUrl("  ")).toBeUndefined();
  });
});
