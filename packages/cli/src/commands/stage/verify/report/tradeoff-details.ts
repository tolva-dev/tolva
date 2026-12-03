import type { IntentJudgment, RequirementOutcome, TradeoffDelta } from '@tolva/core';

/** The functions whose share of an indicator changed most, under the deltas table. */
export function partLines(moved: readonly TradeoffDelta[]): string[] {
  const broken = moved.filter((delta) => delta.parts?.length);
  if (broken.length === 0) return [];
  return ['', 'Functions that changed most:', ...broken.map(partLine)];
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
