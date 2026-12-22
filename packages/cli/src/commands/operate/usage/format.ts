/** Tokens in thousands or millions, as people read them. */
export function tokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

export function usd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}
