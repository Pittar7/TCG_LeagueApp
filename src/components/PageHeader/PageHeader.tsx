import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

type Props = {
  title: string;
  /** Krótki opis pod tytułem. */
  lead?: string;
  /** Elementy pod nagłówkiem, np. podzakładki. */
  children?: ReactNode;
};

/** Nagłówek strony: tytuł (jedyne h1 na stronie) i opcjonalny opis. */
export function PageHeader({ title, lead, children }: Props) {
  return (
    <div className={styles.header}>
      <h1>{title}</h1>
      {lead && <p className={styles.lead}>{lead}</p>}
      {children}
    </div>
  );
}
