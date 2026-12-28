import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "sm";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  /** Na telefonie przycisk zajmuje całą szerokość, na komputerze tyle, ile treść. */
  fullWidthOnMobile?: boolean;
};

/** Jeden przycisk dla całej aplikacji. Odmiany wyglądu to warianty, a nie osobne komponenty. */
export function Button({
  variant = "primary",
  size = "md",
  fullWidthOnMobile = false,
  className,
  type = "button",
  ...rest
}: ButtonProps) {
  const classes = [
    styles.button,
    styles[variant],
    styles[size],
    fullWidthOnMobile ? styles.fullWidthOnMobile : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return <button type={type} className={classes} {...rest} />;
}
