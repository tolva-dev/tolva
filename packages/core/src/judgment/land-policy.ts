import { matchesGlob } from 'node:path';
import type { Origin } from '../flow/change.ts';

export type UpdateType = 'major' | 'minor' | 'patch' | 'unknown';
export type LandAction = 'merge' | 'comment';

export interface LandFacts {
  origin: Origin;
  update: UpdateType;
  author: string;
  labels: string[];
  areas: string[];
}

export interface LandRule {
  match: Partial<Record<'origin' | 'update' | 'author' | 'label' | 'area', string | string[]>>;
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

const version = /^v?(\d{1,9})\.(\d{1,9})\.(\d{1,9})/;

export function updateTypeOf(title: string): UpdateType {
  const from = title.indexOf('from ');
  const to = title.indexOf(' to ', from);
  if (from === -1 || to === -1) return 'unknown';
  const before = version.exec(title.slice(from + 5));
  const after = version.exec(title.slice(to + 4));
  if (!before || !after) return 'unknown';
  if (before[1] !== after[1]) return 'major';
  return before[2] !== after[2] ? 'minor' : 'patch';
}

function matches({ match }: LandRule, facts: LandFacts): boolean {
  const values = {
    origin: [facts.origin],
    update: [facts.update],
    author: [facts.author],
    label: facts.labels,
    area: facts.areas,
  };
  return Object.entries(match).every(([key, expected]) => {
    const wanted = Array.isArray(expected) ? expected : [expected];
    return values[key as keyof typeof values].some((value) => wanted.includes(value));
  });
}

/** Areas whose patterns cover every changed file, so `area: docs` means a documentation-only change. */
export function areasOf(
  paths: string[],
  areas: Readonly<Record<string, readonly string[]>>,
): string[] {
  if (paths.length === 0) return [];
  return Object.entries(areas)
    .filter(([, patterns]) =>
      paths.every((path) => patterns.some((pattern) => matchesGlob(path, pattern))),
    )
    .map(([name]) => name);
}
