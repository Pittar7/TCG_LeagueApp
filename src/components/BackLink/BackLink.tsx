import Link from "next/link";
import styles from "./BackLink.module.css";

/** Link powrotu do strony nadrzędnej, nad nagłówkiem strony. */
type Props = {
  href: string;
  children: string;
  /** Bezpośrednio nad nagłówkiem strony: link przysuwa się do nagłówka. */
  overHeader?: boolean;
};

export function BackLink({ href, children, overHeader = false }: Props) {
  return (
    <Link href={href} className={overHeader ? `${styles.link} ${styles.overHeader}` : styles.link}>
      <span aria-hidden="true">←</span> {children}
    </Link>
  );
}
