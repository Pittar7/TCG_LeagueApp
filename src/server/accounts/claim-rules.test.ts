import { describe, expect, it } from "vitest";

import { CLAIM_ALPHABET, claimCodeFromBytes, normalizeClaimCode } from "./claim-rules";

describe("kod do przejęcia profilu", () => {
  it("ma 8 znaków z alfabetu bez I, O, 0 i 1, w dwóch grupach", () => {
    const code = claimCodeFromBytes(new Uint8Array([0, 1, 2, 3, 31, 32, 63, 255]));
    expect(code).toBe("ABCD-9A99");
    expect(CLAIM_ALPHABET).toHaveLength(32);
    expect(CLAIM_ALPHABET).not.toMatch(/[IO01]/);
  });

  it("wielkość liter, spacje i myślniki nie mają znaczenia", () => {
    expect(normalizeClaimCode(" k7qm-9xta ")).toBe("K7QM9XTA");
    expect(normalizeClaimCode("K7QM 9XTA")).toBe("K7QM9XTA");
  });

  it("odrzuca złą długość i mylące znaki", () => {
    expect(normalizeClaimCode("K7QM9XT")).toBeNull();
    expect(normalizeClaimCode("K7QM9XTO")).toBeNull();
    expect(normalizeClaimCode("")).toBeNull();
    expect(normalizeClaimCode(null)).toBeNull();
  });
});
