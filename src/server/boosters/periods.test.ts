import { describe, expect, it } from "vitest";

import { adminCheck, boosterCounter, boosterPeriods, periodOn, type BoosterRules } from "./periods";

const perTournament: BoosterRules = {
  mode: "per_tournament",
  qty: 1,
  everyWeeks: 2,
  seasonStart: "2027-01-01",
  seasonEnd: null,
};

describe("okresy za turniej (przykłady z 5.3)", () => {
  it("czwartek 7.01, następny czwartek 14.01: okres 7–13.01", () => {
    const periods = boosterPeriods(
      perTournament,
      [
        { date: "2027-01-07", opensPeriod: true },
        { date: "2027-01-14", opensPeriod: true },
      ],
      "2027-01-20",
    );
    expect(periods[0]).toEqual({ start: "2027-01-07", end: "2027-01-13", qty: 1 });
    expect(periods[1]).toEqual({ start: "2027-01-14", end: "2027-01-20", qty: 1 });
  });

  it("wtorek 5.01 i sobota 9.01: 5–8.01, od 9.01 nowy", () => {
    const periods = boosterPeriods(
      perTournament,
      [
        { date: "2027-01-09", opensPeriod: true },
        { date: "2027-01-05", opensPeriod: true },
      ],
      "2027-01-10",
    );
    expect(periods.map((p) => [p.start, p.end])).toEqual([
      ["2027-01-05", "2027-01-08"],
      ["2027-01-09", "2027-01-15"],
    ]);
  });

  it("bez następnego turnieju 7 dni, potem przerwa (zaległy)", () => {
    const periods = boosterPeriods(
      perTournament,
      [{ date: "2027-01-07", opensPeriod: true }],
      "2027-01-20",
    );
    expect(periods).toEqual([{ start: "2027-01-07", end: "2027-01-13", qty: 1 }]);
    expect(periodOn(periods, "2027-01-13")).not.toBeNull();
    expect(periodOn(periods, "2027-01-14")).toBeNull();
  });

  it("dwa turnieje jednego dnia: jeden okres z sumą, turniej bez boostera nie otwiera okresu", () => {
    const periods = boosterPeriods(
      perTournament,
      [
        { date: "2027-01-07", opensPeriod: true },
        { date: "2027-01-07", opensPeriod: true },
        { date: "2027-01-10", opensPeriod: false },
      ],
      "2027-01-08",
    );
    expect(periods).toEqual([{ start: "2027-01-07", end: "2027-01-13", qty: 2 }]);
  });
});

describe("okresy co X tygodni", () => {
  it("co 2 tygodnie od startu sezonu, tylko rozpoczęte, nie po końcu sezonu", () => {
    const rules: BoosterRules = {
      ...perTournament,
      mode: "every_weeks",
      everyWeeks: 2,
      seasonEnd: "2027-01-20",
    };
    const periods = boosterPeriods(rules, [], "2027-02-28");
    expect(periods.map((p) => [p.start, p.end])).toEqual([
      ["2027-01-01", "2027-01-14"],
      ["2027-01-15", "2027-01-28"],
    ]);
  });
});

describe("licznik", () => {
  it("kupione 3 / 5, możesz dokupić 2; nie schodzi poniżej zera", () => {
    const periods = [
      { start: "2027-01-01", end: "2027-01-06", qty: 1 },
      { start: "2027-01-07", end: "2027-01-13", qty: 2 },
      { start: "2027-01-14", end: "2027-01-20", qty: 2 },
      { start: "2027-01-21", end: "2027-01-27", qty: 1 },
    ];
    const counter = boosterCounter({
      periods,
      today: "2027-01-15",
      openings: [
        { day: "2027-01-02", packs: 1 },
        { day: "2027-01-08", packs: 2 },
      ],
    });
    expect(counter).toMatchObject({ entitled: 5, bought: 3, available: 2, startedPeriods: 3 });
    expect(boosterCounter({ periods, today: "2027-01-15", openings: [], extra: 2 })).toMatchObject({
      entitled: 7,
      extra: 2,
    });
    expect(counter.current?.start).toBe("2027-01-14");
    expect(counter.nextStart).toBe("2027-01-21");
    expect(
      boosterCounter({ periods, today: "2027-01-01", openings: [{ day: "2027-01-01", packs: 4 }] })
        .available,
    ).toBe(0);
  });
});

describe("kto potwierdza", () => {
  const period = { start: "2027-01-07", end: "2027-01-13", qty: 1 };
  it("pierwszy w okresie: tylko świadek", () => {
    expect(adminCheck({ period, packsInPeriod: 0, packCount: 1 })).toEqual({
      needsAdmin: false,
      suggestedReason: null,
    });
  });
  it("kolejny w okresie albo kilka naraz: admin, dodatkowe", () => {
    expect(adminCheck({ period, packsInPeriod: 1, packCount: 1 }).suggestedReason).toBe("extra");
    expect(
      adminCheck({ period: { ...period, qty: 3 }, packsInPeriod: 0, packCount: 2 }).needsAdmin,
    ).toBe(true);
  });
  it("poza okresem: admin, zaległe", () => {
    expect(adminCheck({ period: null, packsInPeriod: 0, packCount: 1 })).toEqual({
      needsAdmin: true,
      suggestedReason: "backlog",
    });
  });
});
