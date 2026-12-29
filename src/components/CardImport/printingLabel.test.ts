import { describe, expect, it } from "vitest";
import { parsePrintingKey, printingLabel } from "./printingLabel";

const labels = {
  setName: (code: string) => ({ IMP: "Imperion 1st Ed", IMPU: "Imperion" })[code] ?? code,
  finish: (v: string) => ({ standard: "Zwykła", foil: "Foil" })[v] ?? v,
  variant: (v: string) => ({ framebreak: "Framebreak" })[v] ?? v,
};

describe("printingLabel", () => {
  it("zamienia klucz na czytelny opis", () => {
    expect(printingLabel(parsePrintingKey("IMP|IMP087|foil|normal"), labels)).toBe(
      "Imperion 1st Ed · IMP087 · Foil",
    );
  });

  it("pokazuje wariant, gdy nie jest zwykły", () => {
    expect(printingLabel(parsePrintingKey("IMPU|IMP127F|foil|framebreak"), labels)).toBe(
      "Imperion · IMP127F · Foil · Framebreak",
    );
  });

  it("nieznany dodatek zostaje kodem, a niepełny klucz nie psuje opisu", () => {
    expect(printingLabel(parsePrintingKey("VSP|VSP001"), labels)).toBe("VSP · VSP001");
  });
});
