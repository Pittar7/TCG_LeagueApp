import { describe, expect, it } from "vitest";
import cardsResponse from "./__fixtures__/api-cards.json";
import setsResponse from "./__fixtures__/api-sets.json";
import { catalogFromResponses } from "./source";

describe("catalogFromResponses", () => {
  const result = catalogFromResponses(setsResponse, cardsResponse, "test");

  it("buduje katalog bez błędów", () => {
    expect(result.errors).toEqual([]);
    expect(result.catalog?.sets.map((s) => s.code)).toEqual(["IMP", "IMPU", "KS", "PRO"]);
    expect(result.catalog?.cards).toHaveLength(9);
    expect(result.catalog?.printings).toHaveLength(11);
  });

  it("zapisuje statystyki EoA w attributes, a koszt w polu wspólnym", () => {
    const vermillion = result.catalog!.cards.find((c) => c.name.startsWith("Vermillion"))!;
    expect(vermillion.cost).toBe(3);
    expect(vermillion.colors).toEqual(["Nox"]);
    expect(vermillion.attributes).toMatchObject({
      renowned: true,
      costVariable: false,
      influence: { kind: "variable" },
      attack: { kind: "value", value: 1 },
    });
  });

  it("łączy wydanie z kartą po nazwie i z dodatkiem po kodzie", () => {
    const akeno = result.catalog!.printings.find((p) => p.cardName.startsWith("Akeno"))!;
    expect(akeno).toMatchObject({
      key: "IMPU|IMP127F|foil|framebreak",
      setCode: "IMPU",
      externalId: "IMP127F",
      isStarterCard: false,
    });
  });

  it("nie buduje katalogu przy błędach", () => {
    const broken = catalogFromResponses(setsResponse, { StatusCode: 200 }, "test");
    expect(broken.catalog).toBeUndefined();
    expect(broken.errors.length).toBeGreaterThan(0);
  });
});
