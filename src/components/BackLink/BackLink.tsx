import Link from "next/link";
import styles from "./BackLink.module.css";

/** Link powrotu do strony nadrzędnej, nad nagłówkiem strony. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={styles.link}>
      <span aria-hidden="true">←</span> {children}
    </Link>
  );
}
