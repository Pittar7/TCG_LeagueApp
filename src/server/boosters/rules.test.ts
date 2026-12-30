import { describe, expect, it } from "vitest";

import {
  matchesCode,
  shortCode,
  diffLines,
  afterWitness,
  validOpenedOn,
  canEdit,
  checkCount,
  detectImage,
  mergeCards,
  scaledSize,
  totalCards,
} from "./rules";

describe("lista kart", () => {
  it("łączy powtórzenia i pomija złe liczby", () => {
    const merged = mergeCards([
      { cardId: "a", count: 2 },
      { cardId: "b", count: 0 },
      { cardId: "a", count: 1 },
      { cardId: "c", count: 1.5 },
    ]);
    expect(merged).toEqual([{ cardId: "a", count: 3 }]);
    expect(totalCards(merged)).toBe(3);
  });
});

describe("liczba kart w boosterze", () => {
  const size = { min: 12, max: 12 };
  it("12 kart na booster", () => {
    expect(checkCount(12, 1, size)).toBe("ok");
    expect(checkCount(11, 1, size)).toBe("too-few");
    expect(checkCount(13, 1, size)).toBe("too-many");
    expect(checkCount(24, 2, size)).toBe("ok");
  });
});

describe("statusy", () => {
  it("edycja tylko przed potwierdzeniem", () => {
    expect(canEdit("pending_witness")).toBe(true);
    expect(canEdit("returned")).toBe(true);
    expect(canEdit("approved")).toBe(false);
    expect(canEdit("withdrawn")).toBe(false);
  });
});

describe("zdjęcia", () => {
  it("rozpoznaje format po bajtach", () => {
    const webp = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);
    expect(detectImage(webp)).toBe("image/webp");
    expect(detectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImage(new Uint8Array([60, 115, 118, 103]))).toBeNull();
  });

  it("zmniejsza dłuższy bok do 1600 px, nie powiększa", () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("po świadku", () => {
  it("ponad limit czeka na admina, chyba że świadek jest adminem", () => {
    expect(afterWitness(false, false)).toBe("approved");
    expect(afterWitness(true, false)).toBe("pending_admin");
    expect(afterWitness(true, true)).toBe("approved");
  });
});

describe("data otwarcia (admin)", () => {
  it("od startu sezonu do dziś", () => {
    expect(validOpenedOn("2027-01-04", "2027-01-01", "2027-01-07")).toBe(true);
    expect(validOpenedOn("2026-12-31", "2027-01-01", "2027-01-07")).toBe(false);
    expect(validOpenedOn("2027-01-08", "2027-01-01", "2027-01-07")).toBe(false);
    expect(validOpenedOn("2027-02-30", "2027-01-01", "2027-03-07")).toBe(false);
  });
});

describe("różnice list", () => {
  it("tylko zmienione karty, z różnicą", () => {
    expect(
      diffLines(
        [
          { cardId: "a", count: 2 },
          { cardId: "b", count: 1 },
        ],
        [
          { cardId: "a", count: 1 },
          { cardId: "c", count: 1 },
          { cardId: "b", count: 1 },
        ],
      ).sort((x, y) => x.cardId.localeCompare(y.cardId)),
    ).toEqual([
      { cardId: "a", before: 2, after: 1, delta: -1 },
      { cardId: "c", before: 0, after: 1, delta: 1 },
    ]);
  });
});

describe("krótki kod", () => {
  it("6 znaków, wyszukiwanie bez względu na wielkość liter", () => {
    const id = "ab12cd34-0000-4000-8000-000000000000";
    expect(shortCode(id)).toBe("AB12CD");
    expect(matchesCode(id, "ab12 cd")).toBe(true);
    expect(matchesCode(id, "AB1")).toBe(false);
    expect(matchesCode(id, "zz12cd")).toBe(false);
  });
});
