import type { ReviewOutcome, ReviewUsage } from '@tolva/core';
import { version } from '../../../../runtime/cli/version.ts';
import type { ReviewReportInput } from './input.ts';

/** Which tolva and which agents reviewed the head, what it cost, and how to review it again. */
export function footer({ outcome, number }: ReviewReportInput): string[] {
  const parts = [
    `tolva ${version}`,
    agents(outcome),
    ...(outcome.usage ? [spent(outcome.usage)] : []),
    `re-run with \`tolva stage:review ${number} --force\``,
  ];
  return ['---', '', `<sub>${parts.join(' · ')}</sub>`];
}

function agents({ reviewer, refuter }: ReviewOutcome): string {
  return reviewer === refuter
    ? `reviewed by ${reviewer}`
    : `reviewed by ${reviewer}, refuted by ${refuter}`;
}

function spent({ calls, inputTokens, outputTokens, costUsd }: ReviewUsage): string {
  const tokens = `${Math.round((inputTokens + outputTokens) / 1000)}k tokens`;
  const cost = costUsd > 0 ? `, $${costUsd.toFixed(2)}` : '';
  return `${calls} call(s), ${tokens}${cost}`;
}
