import type { DiffReport } from '../signals/diff.ts';
import { judgeTradeoff, type TradeoffInput, type TradeoffPolicy } from './tradeoff.ts';
import type { Finding } from './verdicts.ts';

export interface Spec {
  id: string;
  aspect?: string;
  base: number | null;
  head: number;
  unit?: string;
  direction?: 'up' | 'down';
  tolerance?: number | null;
  informational?: true;
  kind?: 'size';
}

export function quality(specs: Spec[]): DiffReport {
  const indicator = ({ id, base, head, unit = 'signals', direction = 'down', ...rest }: Spec) => ({
    ...{ id, summary: '', direction, unit, value: head, base, baseStatus: 'ok', status: 'ok' },
    ...{ tolerance: rest.tolerance === undefined ? 3 : rest.tolerance, target: 0, best: head },
    ...{ drawdown: 0, trend: null, signals: [] },
    ...(rest.informational && { informational: true }),
    ...(rest.kind && { kind: rest.kind }),
  });
  const aspects = [...new Set(specs.map((spec) => spec.aspect ?? 'maintainability'))];
  return {
    base: 'main',
    modules: [],
    resolved: [],
    aspects: aspects.map((id) => ({
      id,
      weight: 'normal',
      indicators: specs.filter((spec) => (spec.aspect ?? 'maintainability') === id).map(indicator),
    })),
  } as unknown as DiffReport;
}

export const lines = (base: number, head: number): Spec => ({
  ...{ id: 'metrics/code-lines', base, head, unit: 'lines', informational: true },
});
export const cyclomatic = (base: number, head: number): Spec => ({
  ...{ id: 'complexity/cyclomatic-total', base, head, unit: 'cyclomatic', informational: true },
});

export const overBudget: Finding = {
  ...{ check: 'transition', kind: 'transition/over-budget', severity: 'medium' },
  ...{ subject: 'the change', message: '412 lines over 300', fingerprint: 'budget' },
};

export const offsetRule = {
  finding: 'transition/over-budget',
  when: { improved: ['complexity/cyclomatic-total'], min: 1 },
};

export function run(
  specs: Spec[],
  policy: TradeoffPolicy = {},
  extra: Partial<TradeoffInput> = {},
  origin = 'improve',
) {
  const input = { policy, weights: {}, change: [], ...extra };
  const options = { context: { origin, areas: [] }, head: 'h' };
  return judgeTradeoff([overBudget], options, quality(specs), input);
}
