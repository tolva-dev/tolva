import type { WorkItem, WorkKind } from '@tolva/core';
import { implementWork } from '../../stage/build/implement-attempts.ts';
import { buildWork } from '../../stage/build/round.ts';

/** How much of each resource may be in use at once on this machine. */
export interface Limits {
  /** Agent calls on the machine. */
  agents: number;
  /** Agent calls per agent runner (`claude`, `codex`, ...). */
  perRunner: number;
  /** Worktrees for verify, revise, improve, learn, Build's implementation, claim cases: `--jobs`. */
  worktrees: number;
}

export const defaultLimits: Omit<Limits, 'worktrees'> = { agents: 2, perRunner: 1 };

type Resource = 'train' | 'worktree' | 'agent';

const uses: Readonly<Record<WorkKind, readonly Resource[]>> = {
  verify: ['worktree'],
  review: ['agent'],
  revise: ['worktree', 'agent'],
  'update-base': ['train'],
  regenerate: ['train'],
  merge: ['train'],
  escalate: ['train'],
  decision: [],
  improve: ['worktree', 'agent'],
  learn: ['worktree', 'agent'],
  ledger: [],
  record: [],
  triage: ['agent'],
  'build-round': ['agent'],
  'build-implement': ['worktree', 'agent'],
  cases: ['worktree', 'agent'],
  promote: [],
  release: ['agent'],
};

/** The resource keys an item holds while it runs; reviews may use both the reviewer and refuter. */
export function claimsOf(item: WorkItem, runners: readonly string[]): string[] {
  const used = item.kind === 'review' ? runners : runners.slice(0, 1);
  const claims = uses[item.kind].flatMap((resource) => {
    if (resource === 'train') return [`train:${item.repo}`];
    if (resource === 'agent') return ['agent', ...used.map((id) => `agent:${id}`)];
    return [resource];
  });
  return [...new Set(claims)];
}

/** Whether items of the kind call a model, so the model budgets apply to them. */
export function usesAgent(kind: WorkKind): boolean {
  return uses[kind].includes('agent');
}

/** Whether items of the kind check out a worktree of the clone. */
export function usesWorktree(kind: WorkKind): boolean {
  return uses[kind].includes('worktree');
}

/** The `stage` the agent reports of an item's command name, where its own kind is not it. */
const reportStages: Partial<Record<WorkKind, string>> = {
  'build-round': buildWork,
  'build-implement': implementWork,
};

/** The work an item's daily budgets count, as its command's `agent/report` events name it. */
export function budgetWorkOf(kind: WorkKind): string {
  return reportStages[kind] ?? kind;
}

/** Whether every claim fits under its limit given what is in use. */
export function admits(
  claims: readonly string[],
  usage: ReadonlyMap<string, number>,
  limits: Limits,
): boolean {
  return claims.every((key) => (usage.get(key) ?? 0) < limitOf(key, limits));
}

function limitOf(key: string, limits: Limits): number {
  if (key.startsWith('train:')) return 1;
  if (key.startsWith('agent:')) return limits.perRunner;
  return key === 'agent' ? limits.agents : limits.worktrees;
}
