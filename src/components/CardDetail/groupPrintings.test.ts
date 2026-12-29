import { describe, expect, it } from "vitest";
import { groupByImage } from "./groupPrintings";

const p = (key: string, image: string | null) => ({ key, imageUrl: image, imageLargeUrl: image });

describe("groupByImage", () => {
  it("łączy wersje z tą samą grafiką w jedną grupę", () => {
    const groups = groupByImage([
      p("std", "a.png"),
      p("foil", "a.png"),
      p("impu", "a.png"),
      p("frame", "b.png"),
    ]);
    expect(groups.map((g) => g.printings.map((x) => x.key))).toEqual([
      ["std", "foil", "impu"],
      ["frame"],
    ]);
  });

  it("wersje bez grafiki zostają osobno", () => {
    expect(groupByImage([p("a", null), p("b", null)])).toHaveLength(2);
  });
});
