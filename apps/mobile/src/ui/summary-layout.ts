/**
 * Balanced column counts for summary value grids.
 *
 * Count-blind flex wrapping (minWidth only) rendered four values as 3+1
 * on wide screens. The counts below keep grids balanced: four items use
 * a 2×2 layout, three use one row of three, and larger counts wrap at a
 * maximum of three columns. Basis percentages pair with the existing
 * `minWidth: 96` legibility floor and `flexGrow: 1` in the renderer, so
 * narrow screens still wrap to the next balanced row.
 */

export function summaryColumnsForCount(count: number): number {
  const normalized = normalizeCount(count);
  if (normalized <= 0) return 0;
  if (normalized === 1) return 1;
  if (normalized === 2) return 2;
  if (normalized === 3) return 3;
  // Four items would otherwise land 3+1 at minWidth-only wrapping.
  if (normalized === 4) return 2;
  return 3;
}

export function summaryEntryFlexBasis(count: number): string {
  switch (summaryColumnsForCount(count)) {
    case 1:
      return "100%";
    case 2:
      return "48%";
    case 3:
      return "31%";
    default:
      return "100%";
  }
}

function normalizeCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.max(0, Math.floor(count));
}
