import {
  sizeReference,
  type IntentJudgment,
  type RequirementOutcome,
  type SizeScoring,
  type TradeoffDelta,
} from '@tolva/core';

/** The functions whose share of an indicator changed most, under the deltas table. */
export function partLines(moved: readonly TradeoffDelta[]): string[] {
  const broken = moved.filter((delta) => delta.parts?.length);
  if (broken.length === 0) return [];
  return ['', 'Functions that changed most:', ...broken.map(partLine)];
}

/** How size-like indicators were scored, and the absolute net beside the relative one. */
export function sizingLines(sizing: SizeScoring | undefined, band: number): string[] {
  if (!sizing) return [];
  if (!sizing.relative || sizing.absoluteNet === undefined)
    return ['', `Size-like indicators are scored by their absolute deltas (${sizing.reason}).`];
  const growth = Math.round((sizing.growth ?? 1) * 10_000) / 100;
  const absolute = Math.round(sizing.absoluteNet * 100) / 100;
  const absoluteClass = absolute >= band ? 'improved' : absolute <= -band ? 'worse' : 'neutral';
  return [
    '',
    `Size-like indicators are scored against the change (${sizing.reason}): each by its move beyond growing at the base's density, \`${sizeReference}\` at ${growth}% of the base. With absolute deltas the net would be ${absolute > 0 ? '+' : ''}${absolute}, ${absoluteClass}.`,
  ];
}

/** Each work-type requirement's indicator, met or not, and why. */
export function requirementLines(requirements: readonly RequirementOutcome[]): string[] {
  if (requirements.length === 0) return [];
  return ['', ...requirements.map(requirementLine)];
}

/** What the bounded intent check said, shown as evidence beside the owner's decision. */
export function intentLines(intent: IntentJudgment | undefined): string[] {
  if (!intent) return [];
  return [
    '',
    `**Intent check** (${intent.agent}, evidence only): justified ${intent.justified}. ${intent.reason}`,
  ];
}

function partLine({ id, parts = [] }: TradeoffDelta): string {
  const each = parts.map(
    ({ key, base, head, delta }) =>
      `\`${key}\` ${base ?? 'new'} → ${head ?? 'removed'} (${delta > 0 ? '+' : ''}${delta})`,
  );
  return `- \`${id}\`: ${each.join(', ')}`;
}

const marks = { true: 'met', false: 'not met', null: 'not checked' } as const;

function requirementLine(outcome: RequirementOutcome): string {
  const what = outcome.check === 'improves' ? 'improves' : 'not worse';
  const mark = marks[`${outcome.met}`];
  return `- Requirement ${outcome.requirement} (${outcome.workType}: \`${outcome.indicator}\` ${what}): ${mark}, ${outcome.reason}`;
}
