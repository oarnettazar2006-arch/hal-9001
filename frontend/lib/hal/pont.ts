// Same passage test for the brief bridges (C01). Type-only import: this file also runs under plain Node.
import type { Source } from "@/lib/api/types";

/**
 * Same passage = same source AND same minute, page and excerpt. The id alone names a whole video,
 * where two procedures follow each other (doors at 00:00, brakes at 00:40).
 */
export function memePassage(a: Source | undefined, b: Source): boolean {
  return (
    a !== undefined &&
    a.id === b.id &&
    a.minute === b.minute &&
    a.page === b.page &&
    (a.extrait ?? null) === (b.extrait ?? null)
  );
}
