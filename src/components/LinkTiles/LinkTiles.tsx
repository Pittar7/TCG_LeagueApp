import Link from "next/link";
import styles from "./LinkTiles.module.css";

export type LinkTile = {
  href: string;
  title: string;
  text: string;
};

/** Siatka kafelków, z których każdy jest w całości linkiem. */
export function LinkTiles({ items }: { items: readonly LinkTile[] }) {
  return (
    <ul className={styles.grid}>
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className={styles.tile}>
            <span className={styles.title}>{item.title}</span>
            <span className={styles.text}>{item.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
