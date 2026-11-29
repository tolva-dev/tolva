import { verdictTopic, type Answers, type IgnoredBecause } from '@tolva/core';
import { describeOverride } from '../../../../runtime/stage/overrides.ts';
import type { ReportInput } from './input.ts';

type Ignored = Answers['ignored'][number];

const verbs = verdictTopic.options.map((option) => `\`${option.verb}\``).join(' or ');
const reasons: Record<IgnoredBecause, string> = {
  'not-an-option': `not an option here; the verdict takes ${verbs}`,
  'no-authority': 'answers need write access to the repository',
  'before-version': 'given before this head was pushed',
};

/** Answers that applied to this head, and those that did not with why. */
export function answers({ overrides = [], ignoredAnswers = [] }: ReportInput): string[] {
  return [
    ...(overrides.length > 0
      ? ['### Overrides', '', ...overrides.map((each) => `- ${describeOverride(each)}`), '']
      : []),
    ...(ignoredAnswers.length > 0
      ? ['### Answers that did not count', '', ...ignoredAnswers.map(ignoredLine), '']
      : []),
  ];
}

function ignoredLine(answer: Ignored): string {
  const command = ['/tolva', answer.verb, answer.argument].filter(Boolean).join(' ');
  return `- \`${command}\` by @${answer.by}: ${reasons[answer.because]}`;
}
