import { useTranslations } from "next-intl";
import { formatStat, type Stat } from "../stats";
import styles from "./CardStats.module.css";

type Attributes = Record<string, unknown>;

function asStat(value: unknown): Stat {
  if (typeof value === "object" && value !== null && "kind" in value) return value as Stat;
  return { kind: "none" };
}

/** Statystyki karty EoA: koszt, atak, zdrowie, wpływ. Pokazuje tylko te, które karta ma. */
export function CardStats({ cost, attributes }: { cost: number | null; attributes: Attributes }) {
  const t = useTranslations("Games.eoa.stats");
  const costStat: Stat =
    attributes.costVariable === true
      ? { kind: "variable" }
      : cost === null
        ? { kind: "none" }
        : { kind: "value", value: cost };

  const stats: [string, Stat][] = [
    ["cost", costStat],
    ["attack", asStat(attributes.attack)],
    ["health", asStat(attributes.health)],
    ["influence", asStat(attributes.influence)],
  ];
  const shown = stats.filter(([, stat]) => stat.kind !== "none");
  if (shown.length === 0) return null;

  return (
    <dl className={styles.stats}>
      {shown.map(([key, stat]) => (
        <div key={key} className={styles.stat}>
          <dt>{t(key as "cost")}</dt>
          <dd>{formatStat(stat)}</dd>
        </div>
      ))}
    </dl>
  );
}
