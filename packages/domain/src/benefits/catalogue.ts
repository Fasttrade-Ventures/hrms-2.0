/** Active catalogue rows, in the same order they were given. */
export function visibleBenefits(
  rows: Array<{ active: boolean; title: string; discountText: string }>,
): Array<{ title: string; discountText: string }> {
  const visible: Array<{ title: string; discountText: string }> = [];
  for (const row of rows) {
    if (!row.active) continue;
    visible.push({ title: row.title, discountText: row.discountText });
  }
  return visible;
}
