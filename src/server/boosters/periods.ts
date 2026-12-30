// Okresy boosterowe i licznik (specyfikacja 5.3, 12.57). Czysta logika, bez bazy.
// Daty to dni w strefie Europe/Warsaw w formacie RRRR-MM-DD.

export type BoosterMode = "per_tournament" | "every_weeks";

export type BoosterRules = {
  mode: BoosterMode;
  /** Boostery na okres. */
  qty: number;
  /** Długość okresu w trybie „co X tygodni”. */
  everyWeeks: number;
  /** Start sezonu (początek pierwszego okresu w trybie tygodniowym). */
  seasonStart: string;
  /** Koniec sezonu: po nim nie zaczynają się nowe okresy. */
  seasonEnd: string | null;
};

export type TournamentDay = { date: string; opensPeriod: boolean };

export type Period = { start: string; end: string; qty: number };

/** Okres bez następnego turnieju trwa 7 dni, licząc dzień turnieju. */
export const OPEN_PERIOD_DAYS = 7;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Okresy sezonu. Za turniej: każdy dzień z turniejem „Przysługuje nowy booster” otwiera okres
 * do dnia przed następnym takim turniejem (bez następnego: 7 dni). Dwa turnieje jednego dnia
 * to jeden okres z sumą boosterów. Co X tygodni: od startu sezonu, kolejne okresy po X tygodni.
 */
export function boosterPeriods(
  rules: BoosterRules,
  tournaments: readonly TournamentDay[],
  today: string,
): Period[] {
  if (rules.mode === "every_weeks") {
    const length = Math.max(1, rules.everyWeeks) * 7;
    const periods: Period[] = [];
    for (let start = rules.seasonStart; start <= today; start = addDays(start, length)) {
      if (rules.seasonEnd && start > rules.seasonEnd) break;
      periods.push({ start, end: addDays(start, length - 1), qty: rules.qty });
      if (periods.length > 520) break;
    }
    return periods;
  }
  const perDay = new Map<string, number>();
  for (const t of tournaments) {
    if (t.opensPeriod) perDay.set(t.date, (perDay.get(t.date) ?? 0) + 1);
  }
  const days = [...perDay.keys()].sort();
  return days.map((start, i) => ({
    start,
    end: i + 1 < days.length ? addDays(days[i + 1], -1) : addDays(start, OPEN_PERIOD_DAYS - 1),
    qty: rules.qty * (perDay.get(start) ?? 1),
  }));
}

/** Okres, który trwa w podanym dniu, albo null (przerwa: booster jest wtedy zaległy). */
export function periodOn(periods: readonly Period[], day: string): Period | null {
  return periods.find((p) => p.start <= day && day <= p.end) ?? null;
}

export type CounterInput = {
  periods: readonly Period[];
  today: string;
  /** Boostery gracza, które się liczą (bez wycofanych): dzień dodania i liczba boosterów. */
  openings: readonly { day: string; packs: number }[];
  /** Dodatkowe boostery (prośby, przyznane ręcznie, ponad limit), bez cofniętych. */
  extra?: number;
};

export type Counter = {
  /** Boostery ze wszystkich rozpoczętych okresów i dodatkowe. */
  entitled: number;
  /** W tym dodatkowe (prośby, przyznane przez admina, ponad limit). */
  extra: number;
  /** Kupione: potwierdzone i czekające na potwierdzenie. */
  bought: number;
  /** Ile jeszcze można dokupić (nie mniej niż zero). */
  available: number;
  startedPeriods: number;
  current: Period | null;
  /** Początek następnego znanego okresu, jeśli jest. */
  nextStart: string | null;
};

export function boosterCounter({ periods, today, openings, extra = 0 }: CounterInput): Counter {
  const started = periods.filter((p) => p.start <= today);
  const entitled = started.reduce((sum, p) => sum + p.qty, 0) + extra;
  const bought = openings.reduce((sum, o) => sum + o.packs, 0);
  return {
    entitled,
    extra,
    bought,
    available: Math.max(0, entitled - bought),
    startedPeriods: started.length,
    current: periodOn(periods, today),
    nextStart: periods.find((p) => p.start > today)?.start ?? null,
  };
}

export type ReasonType = "backlog" | "extra" | "other";
export const REASON_TYPES: readonly ReasonType[] = ["backlog", "extra", "other"];

export type AdminCheck = { needsAdmin: boolean; suggestedReason: ReasonType | null };

/**
 * Czy booster wymaga zgody admina (tabela „Kto potwierdza” w 5.3):
 * - pierwszy w okresie (do liczby boosterów na okres): tylko świadek,
 * - kolejny w tym samym okresie albo kilka w jednym wpisie: powód i admin („Dodatkowe”),
 * - poza okresem, np. zaległy: powód i admin („Zaległe”).
 * `packsInPeriod` to boostery gracza z tego okresu dodane wcześniej (także czekające).
 */
export function adminCheck(params: {
  period: Period | null;
  packsInPeriod: number;
  packCount: number;
}): AdminCheck {
  if (!params.period) return { needsAdmin: true, suggestedReason: "backlog" };
  if (params.packCount > 1 || params.packsInPeriod + params.packCount > params.period.qty) {
    return { needsAdmin: true, suggestedReason: "extra" };
  }
  return { needsAdmin: false, suggestedReason: null };
}
