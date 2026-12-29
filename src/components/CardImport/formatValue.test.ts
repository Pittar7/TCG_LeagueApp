import { describe, expect, it } from "vitest";
import { formatValue } from "./formatValue";

const labels = { yes: "tak", no: "nie", empty: "(puste)" };

describe("formatValue", () => {
  it("zapisuje proste wartości", () => {
    expect(formatValue(3, labels)).toBe("3");
    expect(formatValue(true, labels)).toBe("tak");
    expect(formatValue(null, labels)).toBe("(puste)");
    expect(formatValue("", labels)).toBe("(puste)");
    expect(formatValue(["Lux", "Nox"], labels)).toBe("Lux, Nox");
  });

  it("zapisuje statystyki jak na karcie", () => {
    expect(formatValue({ kind: "value", value: 4 }, labels)).toBe("4");
    expect(formatValue({ kind: "variable" }, labels)).toBe("X");
    expect(formatValue({ kind: "none" }, labels)).toBe("–");
  });

  it("zapisuje obiekty jako pary klucz: wartość", () => {
    expect(formatValue({ attack: { kind: "value", value: 1 }, renowned: false }, labels)).toBe(
      "attack: 1; renowned: nie",
    );
  });

  it("skleja białe znaki i przycina długie teksty", () => {
    expect(formatValue("a\r\n\r\nb", labels)).toBe("a b");
    const long = formatValue("x".repeat(500), labels);
    expect(long).toHaveLength(160);
    expect(long.endsWith("…")).toBe(true);
  });
});
