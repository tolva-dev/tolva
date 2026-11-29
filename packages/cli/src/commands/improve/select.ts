import type { CheckReport, IndicatorStatus, Signal, Weight } from '@tolva/core';

export interface Candidate {
  rule: string;
  summary: string;
  module: string;
  weight: Weight;
  status: IndicatorStatus;
  value: number;
  signals: Signal[];
}

export interface PullState {
  open: string[];
  closed: { headRef: string; merged: boolean; closedAt: string }[];
}

export interface ImproveSettings {
  wip: number;
  cooldownDays: number;
}

export const branchPrefix = 'tolva/improve/';
const statusRank: Record<IndicatorStatus, number> = { breach: 3, near: 2, dip: 1, ok: 0 };
const weightRank: Record<Weight, number> = { critical: 3, high: 2, normal: 1, low: 0 };
const severityRank = { high: 2, medium: 1, low: 0 } as const;

export function branchFor(rule: string): string {
  return `${branchPrefix}${rule.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export function candidatesOf(report: CheckReport): Candidate[] {
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => {
      const signals = indicator.signals.filter((signal) => signal.fixable === 'deterministic');
      const [first] = signals;
      if (!first) return [];
      const { id: rule, summary, status, value } = indicator;
      return [
        { rule, summary, module: first.module, weight: aspect.weight, status, value, signals },
      ];
    }),
  );
}

export function choose(
  candidates: Candidate[],
  pulls: PullState,
  settings: ImproveSettings,
  now: Date,
) {
  const open = pulls.open.filter((ref) => ref.startsWith(branchPrefix));
  if (open.length >= settings.wip)
    return { reason: `the WIP limit of ${settings.wip} open improvements is reached` };
  const cutoff = now.getTime() - settings.cooldownDays * 86_400_000;
  const suppressed = new Set(
    pulls.closed
      .filter((pull) => !pull.merged && Date.parse(pull.closedAt) >= cutoff)
      .map((pull) => pull.headRef),
  );
  const eligible = candidates.filter(
    (c) => !open.includes(branchFor(c.rule)) && !suppressed.has(branchFor(c.rule)),
  );
  const [candidate] = eligible.toSorted((a, b) => score(b) - score(a));
  return candidate ? { candidate } : { reason: 'nothing deterministic to improve' };
}

function score(candidate: Candidate): number {
  const severity = Math.max(...candidate.signals.map((signal) => severityRank[signal.severity]));
  return (
    statusRank[candidate.status] * 1000 +
    weightRank[candidate.weight] * 100 +
    severity * 10 +
    Math.min(candidate.signals.length, 9)
  );
}
