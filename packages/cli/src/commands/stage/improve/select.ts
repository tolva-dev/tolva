import {
  ruleSlug,
  type AgentFixPolicy,
  type CheckReport,
  type IndicatorStatus,
  type Signal,
  type Weight,
} from '@tolva/core';

export { ruleSlug } from '@tolva/core';

export interface Candidate {
  rule: string;
  summary: string;
  module: string;
  weight: Weight;
  status: IndicatorStatus;
  value: number;
  signals: Signal[];
  fixer: 'deterministic' | 'agent';
  brief?: string;
  /** The rule's agent-fix policy, for agent candidates. */
  policy?: AgentFixPolicy;
  /** The hotspot score (0–100) of the hottest file its signals are in; breaks ties only. */
  hotspot?: number;
}

export interface PullState {
  open: string[];
  closed: { number: number; headRef: string; merged: boolean; closedAt: string }[];
}

export interface ImproveSettings {
  wip: number;
  cooldownDays: number;
  budgets: Readonly<Record<string, number>>;
}

const defaultBudget = 1;

export const branchPrefix = 'tolva/improve/';
const statusRank: Record<IndicatorStatus, number> = { breach: 3, near: 2, dip: 1, ok: 0 };
const weightRank: Record<Weight, number> = { critical: 3, high: 2, normal: 1, low: 0 };
const severityRank = { high: 2, medium: 1, low: 0 } as const;
const agentBatch = 5;

export function branchFor(rule: string): string {
  return `${branchPrefix}${ruleSlug(rule)}`;
}

/**
 * Groups one rule's signals: deterministic ones first, or the most valuable few (the rule's batch)
 * for an agent with the rule's brief.
 */
export function candidatesOf(
  report: CheckReport,
  briefs: ReadonlyMap<string, string>,
  policies: ReadonlyMap<string, AgentFixPolicy> = new Map(),
): Candidate[] {
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => {
      const { id: rule, summary, status, value } = indicator;
      const fixed = byFixer(indicator.signals, briefs.get(rule), policies.get(rule));
      const [first] = fixed?.signals ?? [];
      if (!fixed || !first) return [];
      const base = { rule, summary, module: first.module, weight: aspect.weight, status, value };
      return [{ ...base, ...fixed }];
    }),
  );
}

function byFixer(signals: Signal[], brief: string | undefined, policy?: AgentFixPolicy) {
  const deterministic = signals.filter((signal) => signal.fixable === 'deterministic');
  if (deterministic.length > 0) return { fixer: 'deterministic' as const, signals: deterministic };
  const batch = policy?.batch ?? agentBatch;
  const agent = signals.filter((signal) => signal.fixable === 'agent').slice(0, batch);
  if (!brief || agent.length === 0) return undefined;
  return { fixer: 'agent' as const, signals: agent, brief, ...(policy && { policy }) };
}

export function choose(
  candidates: Candidate[],
  pulls: PullState,
  settings: ImproveSettings,
  now: Date,
): { candidate?: Candidate; reason?: string } {
  const chosen = eligibleOf(candidates, pulls, settings, now);
  if ('reason' in chosen) return chosen;
  const [candidate] = chosen.eligible;
  return candidate ? { candidate } : { reason: 'nothing to improve within the module budgets' };
}

/** The candidates Improve may act on now, most pressing first, or why none may be. */
export function eligibleOf(
  candidates: Candidate[],
  pulls: PullState,
  settings: ImproveSettings,
  now: Date,
): { eligible: Candidate[] } | { reason: string } {
  const open = pulls.open.filter((ref) => ref.startsWith(branchPrefix));
  if (open.length >= settings.wip)
    return { reason: `the WIP limit of ${settings.wip} open improvements is reached` };
  const cutoff = Date.parse(cooldownStart(now, settings.cooldownDays));
  const suppressed = new Set(
    pulls.closed
      .filter((pull) => !pull.merged && Date.parse(pull.closedAt) >= cutoff)
      .map((pull) => pull.headRef),
  );
  const eligible = candidates.filter(
    (c) =>
      !open.includes(branchFor(c.rule)) &&
      !suppressed.has(branchFor(c.rule)) &&
      withinBudget(c.module, open, settings.budgets),
  );
  return { eligible: eligible.toSorted(byScoreThenHotspot) };
}

/** When the cool-down that ends now began, as an ISO time. */
export function cooldownStart(now: Date, cooldownDays: number): string {
  return new Date(now.getTime() - cooldownDays * 86_400_000).toISOString();
}

/** Improve's score first; between equal scores, the candidate in the hotter file. */
function byScoreThenHotspot(a: Candidate, b: Candidate): number {
  return improveScore(b) - improveScore(a) || (b.hotspot ?? 0) - (a.hotspot ?? 0);
}

function withinBudget(module: string, open: string[], budgets: ImproveSettings['budgets']) {
  const held = open.filter((ref) => ref.startsWith(branchFor(`${module}/`))).length;
  return held < (budgets[module] ?? defaultBudget);
}

/** Improve's score: pressure (status, then weight), severity, a deterministic fixer, signals. */
export function improveScore(candidate: Candidate): number {
  const severity = Math.max(...candidate.signals.map((signal) => severityRank[signal.severity]));
  const fixer = candidate.fixer === 'deterministic' ? 5 : 0;
  return pressureOf(candidate) + severity * 10 + fixer + Math.min(candidate.signals.length, 4);
}

/** The indicator's status and the aspect's weight: candidates tied on it are what `rank` orders. */
export function pressureOf(candidate: Candidate): number {
  return statusRank[candidate.status] * 1000 + weightRank[candidate.weight] * 100;
}
