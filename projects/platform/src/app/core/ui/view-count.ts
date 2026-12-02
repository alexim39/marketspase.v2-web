/** Compact audience language shared by video surfaces (tutorials, weekly video). */
export function viewsLabel(count: number | null | undefined): string {
  const value = Math.max(0, Math.floor(Number(count ?? 0) || 0));
  if (value === 0) return 'No views';
  if (value === 1) return '1 view';
  if (value < 1000) return `${value} views`;
  const compact = (scaled: number): number =>
    Number(scaled.toFixed(scaled < 10 ? 1 : 0));
  const thousands = compact(value / 1000);
  if (thousands < 1000) return `${thousands}K views`;
  return `${compact(value / 1_000_000)}M views`;
}
