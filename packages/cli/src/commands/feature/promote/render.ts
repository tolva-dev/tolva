/** What `feature:promote` did with one `goal` feature. */
export interface Promotion {
  id: string;
  outcome: 'opened' | 'planned' | 'open' | 'waiting' | 'deferred';
  pull?: number;
  reason?: string;
}

export interface PromotionsResult {
  base: string;
  promoteAfter: number;
  features: Promotion[];
}

export function renderPromotions({ base, features }: PromotionsResult): string {
  if (features.length === 0) return `No goal features on ${base}.`;
  return features.map(promotionLine).join('\n');
}

function promotionLine({ id, outcome, pull, reason }: Promotion): string {
  const lines: Record<Promotion['outcome'], string> = {
    opened: `opened #${pull} to promote it to invariant`,
    planned: 'would open a pull request to promote it to invariant',
    open: `promotion #${pull} is open`,
    waiting: `stays goal: ${reason}`,
    deferred: `not proposed: ${reason}`,
  };
  return `${id}: ${lines[outcome]}`;
}
