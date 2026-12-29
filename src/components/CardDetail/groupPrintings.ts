// Łączenie wersji karty z tą samą grafiką. W EoA zwykła wersja i foil mają w API
// tę samą grafikę, więc osobne miniatury wyglądałyby jak duplikaty.

export type PrintingWithImage = {
  key: string;
  imageUrl: string | null;
  imageLargeUrl: string | null;
};

export type ImageGroup<T extends PrintingWithImage> = {
  key: string;
  imageUrl: string | null;
  imageLargeUrl: string | null;
  printings: T[];
};

/** Grupy w kolejności pierwszego wystąpienia (domyślne wydanie jest pierwsze). */
export function groupByImage<T extends PrintingWithImage>(
  printings: readonly T[],
): ImageGroup<T>[] {
  const groups = new Map<string, ImageGroup<T>>();
  for (const p of printings) {
    const id = p.imageLargeUrl ?? p.imageUrl ?? p.key;
    const group = groups.get(id);
    if (group) group.printings.push(p);
    else
      groups.set(id, {
        key: p.key,
        imageUrl: p.imageUrl,
        imageLargeUrl: p.imageLargeUrl,
        printings: [p],
      });
  }
  return [...groups.values()];
}
