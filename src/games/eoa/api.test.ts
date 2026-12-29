import { describe, expect, it } from "vitest";
import cardsResponse from "./__fixtures__/api-cards.json";
import setsResponse from "./__fixtures__/api-sets.json";
import {
  checkApiData,
  groupCards,
  parseReleaseDate,
  printingKey,
  toSet,
  type ApiCard,
} from "./api";

// Kopia danych testowych, żeby każdy test mógł je zmienić bez wpływu na inne.
function fixtures() {
  return {
    sets: structuredClone(setsResponse),
    cards: structuredClone(cardsResponse) as { StatusCode: number; Cards: ApiCard[] },
  };
}

describe("checkApiData", () => {
  it("przyjmuje poprawne dane bez błędów i ostrzeżeń", () => {
    const { sets, cards } = fixtures();
    const result = checkApiData(sets, cards);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.cards).toHaveLength(11);
    expect(result.sets).toHaveLength(4);
  });

  it("zgłasza brak listy kart", () => {
    const { sets } = fixtures();
    const result = checkApiData(sets, { StatusCode: 200 });
    expect(result.errors).toContain("getallcardrecords: brak listy Cards");
    expect(result.cards).toBeUndefined();
  });

  it("zgłasza brak pola i zły typ jako błąd", () => {
    const { sets, cards } = fixtures();
    delete (cards.Cards[0] as Partial<ApiCard>).rarity;
    (cards.Cards[1] as unknown as Record<string, unknown>).statSupplyCost = "3";
    const result = checkApiData(sets, cards);
    expect(result.errors).toContain("karta nr 1: brak pola rarity");
    expect(result.errors).toContain(
      "karta nr 2: pole statSupplyCost ma typ string, oczekiwano number",
    );
    expect(result.cards).toBeUndefined();
  });

  it("zgłasza nowe pole, nową frakcję i nowy znacznik jako ostrzeżenia", () => {
    const { sets, cards } = fixtures();
    const card = cards.Cards[5] as ApiCard & { newField?: number };
    card.newField = 1;
    card.cardAffinity = "Umbra";
    card.abilityText = "{Shield} test";
    const result = checkApiData(sets, cards);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        "karta: nowe pole w API: newField",
        'nowa wartość cardAffinity: "Umbra"',
        "nowy znacznik w tekście zdolności: {Shield}",
      ]),
    );
    expect(result.cards).toBeDefined();
  });

  it("zgłasza zdublowane wydanie", () => {
    const { sets, cards } = fixtures();
    cards.Cards.push(structuredClone(cards.Cards[0]));
    const result = checkApiData(sets, cards);
    expect(result.errors).toContain("wydanie IMP|IMP087|standard|normal występuje 2 razy");
  });

  it("zgłasza różne pola gry w wydaniach jednej nazwy", () => {
    const { sets, cards } = fixtures();
    cards.Cards[1].statSupplyCost = 4;
    const result = checkApiData(sets, cards);
    expect(result.errors).toContain(
      'karta "Abandon the Lab": pole statSupplyCost różni się między wydaniami',
    );
  });

  it("zgłasza dodatek spoza listy dodatków", () => {
    const { sets, cards } = fixtures();
    cards.Cards[3].expansionCode = "VSP";
    const result = checkApiData(sets, cards);
    expect(result.errors).toContain("karty z dodatku VSP, którego nie ma na liście dodatków");
  });

  it("ostrzega przed nieznaną wartością specjalną statystyki", () => {
    const { sets, cards } = fixtures();
    cards.Cards[5].statAttack = -5;
    const result = checkApiData(sets, cards);
    expect(result.warnings).toContain("Aegis Defender: nieznana wartość statAttack = -5");
  });
});

describe("printingKey", () => {
  it("łączy dodatek, numer, wykończenie i wariant", () => {
    const card = fixtures().cards.Cards[1];
    expect(printingKey(card)).toBe("IMP|IMP087|foil|normal");
  });
});

describe("parseReleaseDate i toSet", () => {
  it("zamienia datę z API na RRRR-MM-DD", () => {
    expect(parseReleaseDate("8/30/2026 12:00:00 AM")).toBe("2026-08-30");
    expect(parseReleaseDate("1/5/2027 12:00:00 AM")).toBe("2027-01-05");
  });

  it("zwraca null dla nieczytelnej daty", () => {
    expect(parseReleaseDate("wkrótce")).toBeNull();
  });

  it("buduje dodatek", () => {
    expect(toSet(fixtures().sets.Icons[1])).toEqual({
      code: "IMPU",
      name: "Imperion",
      releaseDate: "2026-10-20",
      isPublic: true,
    });
  });
});

describe("groupCards", () => {
  const grouped = groupCards(fixtures().cards.Cards);

  it("tworzy jedną kartę na nazwę, alfabetycznie", () => {
    expect(grouped).toHaveLength(9);
    expect(grouped[0].card.name).toBe("Abandon the Lab");
    expect(grouped.at(-1)?.card.name).toBe("Vermillion, Ghastly Researcher");
  });

  it("zbiera wszystkie wydania karty", () => {
    const lab = grouped.find((g) => g.card.name === "Abandon the Lab");
    expect(lab?.printings.map((p) => p.key)).toEqual([
      "IMP|IMP087|standard|normal",
      "IMP|IMP087|foil|normal",
      "IMPU|IMP087|standard|normal",
    ]);
  });

  it("zamienia statystyki na model aplikacji", () => {
    const lab = grouped.find((g) => g.card.name === "Abandon the Lab")!.card;
    expect(lab.cost).toEqual({ kind: "value", value: 3 });
    expect(lab.attack).toEqual({ kind: "none" });

    const vermillion = grouped.find((g) => g.card.name.startsWith("Vermillion"))!.card;
    expect(vermillion.influence).toEqual({ kind: "variable" });
  });

  it("rozpoznaje karty startowe po cardId", () => {
    const calico = grouped.find((g) => g.card.name.startsWith("Calico"))!;
    expect(calico.printings[0].isStarterCard).toBe(true);
    expect(calico.printings[0].externalId).toBe("BP001");
    const lab = grouped.find((g) => g.card.name === "Abandon the Lab")!;
    expect(lab.printings.every((p) => !p.isStarterCard)).toBe(true);
  });

  it("przygotowuje tekst do wyszukiwania bez znaczników", () => {
    const genesis = grouped.find((g) => g.card.name.startsWith("Genesis"))!.card;
    expect(genesis.abilityPlain).toBe("Test: units cost 1 less.\nExhaust: test effect.");
  });
});
