import type { Origin } from './change.ts';

export type UpdateType = 'major' | 'minor' | 'patch' | 'unknown';
export type LandAction = 'merge' | 'comment';

export interface LandFacts {
  origin: Origin;
  update: UpdateType;
  author: string;
  labels: string[];
}

export interface LandRule {
  match: Partial<Record<'origin' | 'update' | 'author' | 'label', string | string[]>>;
  action: LandAction;
}

export interface LandDecision {
  action: LandAction;
  rule: number | null;
}

export function decideLand(rules: LandRule[], facts: LandFacts): LandDecision {
  const index = rules.findIndex((rule) => matches(rule, facts));
  const rule = rules[index];
  return rule ? { action: rule.action, rule: index } : { action: 'comment', rule: null };
}

export function updateTypeOf(title: string): UpdateType {
  const match = /from v?(\d+)\.(\d+)\.(\d+)\S* to v?(\d+)\.(\d+)\.(\d+)/.exec(title);
  if (!match) return 'unknown';
  const [, fromMajor, fromMinor, , toMajor, toMinor] = match.map(Number);
  if (toMajor !== fromMajor) return 'major';
  return toMinor !== fromMinor ? 'minor' : 'patch';
}

function matches({ match }: LandRule, facts: LandFacts): boolean {
  const values = {
    origin: [facts.origin],
    update: [facts.update],
    author: [facts.author],
    label: facts.labels,
  };
  return Object.entries(match).every(([key, expected]) => {
    const wanted = Array.isArray(expected) ? expected : [expected];
    return values[key as keyof typeof values].some((value) => wanted.includes(value));
  });
}
