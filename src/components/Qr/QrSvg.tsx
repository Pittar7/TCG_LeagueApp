"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/**
 * Kod QR jako SVG z kwadratów. Zawsze czarny na białym (także w ciemnym motywie),
 * żeby aparat go odczytał. Pusty adres: nic nie rysuje.
 */
export function QrSvg({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const modules = useMemo(() => {
    if (!value) return null;
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const size = qr.getModuleCount();
    const cells: string[] = [];
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (qr.isDark(row, col)) cells.push(`M${col + 4},${row + 4}h1v1h-1z`);
      }
    }
    return { size: size + 8, path: cells.join("") };
  }, [value]);
  if (!modules) return null;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${modules.size} ${modules.size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={modules.size} height={modules.size} fill="#ffffff" />
      <path d={modules.path} fill="#000000" />
    </svg>
  );
}
