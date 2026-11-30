import type { Answer, AnswerOutcome, IgnoredBecause, Resolution } from '@tolva/core';
import type { DecideResult } from './index.ts';

/** What was posted, and what the decision came to once the answer was read back. */
export function renderDecide(result: DecideResult): string {
  const where = `#${result.number} ${result.topic}`;
  if (!result.url || !result.resolution) return `${where}: would post \`${result.command}\``;
  return [
    `${where}: posted \`${result.command}\` (${result.url})`,
    answerLine(result.outcome),
    `decision: ${resolutionText(result.resolution)}`,
  ].join('\n');
}

const reasons: Record<IgnoredBecause, string> = {
  'not-an-option': 'the verb is not an option of the open decision',
  'no-authority': 'the author has no write access to the repository',
  'before-version': 'it was written before the version it answers',
};

function answerLine(outcome: AnswerOutcome): string {
  if (!outcome) return 'answer: not read back yet; run the command again later to see it';
  return outcome.counted
    ? `answer: counted, ${describe(outcome.answer)}`
    : `answer: ignored, ${reasons[outcome.answer.because]}`;
}

function resolutionText(resolution: Resolution): string {
  if (resolution.state === 'answered')
    return `answered: ${resolution.answers.map(describe).join('; ')}`;
  return resolution.state === 'defaulted' ? `defaulted to ${resolution.verb}` : resolution.state;
}

function describe({ verb, argument, reason, by }: Answer): string {
  return [verb, argument, reason && `(${reason})`, `by @${by}`].filter(Boolean).join(' ');
}
