import { fingerprint } from '../signals/fingerprint.ts';
import type { TradeoffDelta } from './tradeoff-deltas.ts';
import { listOf, named, round } from './tradeoff-offsets.ts';
import {
  defaultRequirements,
  improveRuleToken,
  type Requirement,
} from './tradeoff-requirement-policy.ts';
import type { Finding } from './verdicts.ts';

/** One indicator a work type's requirement names, and whether the change met it. */
export interface RequirementOutcome {
  requirement: number;
  workType: string;
  check: 'not-worse' | 'improves';
  indicator: string;
  /** `null` when it could not be told: not measured, or no Improve rule to read. */
  met: boolean | null;
  reason: string;
}

export interface RequirementContext {
  deltas: readonly TradeoffDelta[];
  workType?: string | undefined;
  /** The Improve rule the pull request fixes, as its branch names it. */
  rule?: string | undefined;
}

export const requirementKind = 'tradeoff/requirement-unmet';
/** An `improves` requirement the change missed: it did not move what it set out to fix. */
export const noEffectKind = 'tradeoff/no-effect';

/** The work type's requirements (the policy's, else the defaults) against the deltas. */
export function evaluateRequirements(
  required: readonly Requirement[] | undefined,
  context: RequirementContext,
): RequirementOutcome[] {
  const { workType } = context;
  return (required ?? defaultRequirements).flatMap((requirement, index) =>
    workType && listOf(requirement.workType).includes(workType)
      ? [
          ...notWorse(requirement, context).map((each) => ({ requirement: index + 1, ...each })),
          ...improves(requirement, context).map((each) => ({ requirement: index + 1, ...each })),
        ]
      : [],
  );
}

/**
 * A finding for every requirement the change did not meet, stable across heads: an unmet `improves`
 * is `tradeoff/no-effect`, the rest `tradeoff/requirement-unmet`.
 */
export function requirementFindings(outcomes: readonly RequirementOutcome[]): Finding[] {
  return outcomes
    .filter((outcome) => outcome.met === false)
    .map(({ workType, check, indicator, reason }) => ({
      check: 'tradeoff',
      kind: check === 'improves' ? noEffectKind : requirementKind,
      severity: 'medium' as const,
      subject: indicator,
      message: `A ${workType} ${check === 'improves' ? 'must improve' : 'must not worsen'} \`${indicator}\`: ${reason}`,
      fingerprint: fingerprint(requirementKind, workType, check, indicator),
    }));
}

/** The Improve rule's slug as its branch names it, such as `knip-unused-file`. */
export function ruleSlug(rule: string): string {
  return rule.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

type Unnumbered = Omit<RequirementOutcome, 'requirement'>;

function notWorse(requirement: Requirement, { deltas, workType = '' }: RequirementContext) {
  const slack = requirement.slack ?? 0;
  return listOf(requirement.notWorse ?? []).flatMap((entry): Unnumbered[] => {
    const matched = deltas.filter((delta) => named(entry, delta.id));
    const base = { workType, check: 'not-worse' as const };
    if (matched.length === 0)
      return [{ ...base, indicator: entry, met: null, reason: 'not measured' }];
    return matched.map((delta) => ({ ...base, indicator: delta.id, ...worsened(delta, slack) }));
  });
}

function worsened(delta: TradeoffDelta, slack: number) {
  if (delta.normalized === null) return { met: null, reason: 'not measured on the base' };
  const moved = `${moveOf(delta)} (${round(delta.normalized)}× its scale, slack ${slack})`;
  return { met: delta.normalized >= -slack, reason: moved };
}

function improves(requirement: Requirement, context: RequirementContext): Unnumbered[] {
  const { workType = '' } = context;
  return listOf(requirement.improves ?? []).map((entry) => {
    const base = { workType, check: 'improves' as const };
    if (entry === improveRuleToken && !context.rule)
      return { ...base, indicator: entry, met: null, reason: 'no Improve rule named' };
    const delta = context.deltas.find((each) => matchesRule(each.id, entry, context.rule));
    if (!delta) return { ...base, indicator: entry, met: null, reason: 'not measured' };
    if (delta.normalized === null)
      return { ...base, indicator: delta.id, met: null, reason: 'not measured on the base' };
    return { ...base, indicator: delta.id, met: delta.normalized > 0, reason: moveOf(delta) };
  });
}

function matchesRule(id: string, entry: string, rule: string | undefined): boolean {
  return entry === improveRuleToken ? id === rule || ruleSlug(id) === rule : id === entry;
}

function moveOf({ base, head, unit }: TradeoffDelta): string {
  return base === head ? `unchanged at ${head} ${unit}` : `${base} → ${head} ${unit}`;
}
