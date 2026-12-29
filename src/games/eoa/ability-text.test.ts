import { describe, expect, it } from "vitest";
import { abilityPlainText, parseAbilityText } from "./ability-text";

describe("parseAbilityText", () => {
  it("zwraca pustą listę dla pustego tekstu", () => {
    expect(parseAbilityText("")).toEqual([]);
  });

  it("rozpoznaje koszt i Exhaust", () => {
    expect(parseAbilityText("Cost {1} less. {Exhaust}: draw.")).toEqual([
      [
        { type: "text", text: "Cost " },
        { type: "cost", amount: 1 },
        { type: "text", text: " less. " },
        { type: "exhaust" },
        { type: "text", text: ": draw." },
      ],
    ]);
  });

  it("dzieli akapity po \\r\\n i pomija puste linie", () => {
    const paragraphs = parseAbilityText("First. \r\n\r\nSecond.");
    expect(paragraphs).toEqual([
      [{ type: "text", text: "First." }],
      [{ type: "text", text: "Second." }],
    ]);
  });

  it("zostawia nieznany znacznik dosłownie", () => {
    expect(parseAbilityText("{Shield} up")).toEqual([
      [
        { type: "unknown", raw: "{Shield}" },
        { type: "text", text: " up" },
      ],
    ]);
  });
});

describe("abilityPlainText", () => {
  it("usuwa nawiasy znaczników i zachowuje akapity", () => {
    expect(abilityPlainText("Cost {2} less.\r\n\r\n{Exhaust}: draw.")).toBe(
      "Cost 2 less.\nExhaust: draw.",
    );
  });
});
