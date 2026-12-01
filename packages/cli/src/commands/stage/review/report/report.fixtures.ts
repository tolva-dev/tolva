import { judge, reviewOutcomeFindings, type ModelFinding, type ReviewOutcome } from '@tolva/core';
import type { ReviewReportInput } from './input.ts';
import { fakeSite } from '../../../../runtime/forge/forge.fixtures.ts';

export const head = 'c3f8bb0a1d2e3f405162738495a6b7c8d9e0f1a2';

export const offByOne: ModelFinding = {
  path: 'src/range.ts',
  line: 12,
  severity: 'high',
  title: 'Range drops its last element',
  reasoning: 'The loop stops at `end - 1`, so `range(1, 3)` returns `[1, 2]`.',
  reproduction: '`range(1, 3)` returns `[1, 2]`; the docs promise `[1, 2, 3]`.',
  suggestion: '  for (let i = start; i <= end; i++) {',
};

export const staleDocs: ModelFinding = {
  path: 'docs/range.md',
  line: 4,
  severity: 'low',
  title: 'Docs still describe the old signature',
  reasoning: 'The example passes a step argument the function no longer takes.',
  suggestion: 'range(1, 3)',
};

const coderabbit: ReviewOutcome = {
  status: 'ran',
  reviewer: 'coderabbit',
  reviewerName: 'CodeRabbit',
  refuter: 'claude',
  findings: [{ ...offByOne, title: 'Off-by-one in range', reasoning: 'Uses < end.' }],
  refuted: 1,
  unverified: 0,
  checked: [
    {
      finding: { ...offByOne, title: 'Off-by-one in range', reasoning: 'Uses < end.' },
      verdict: 'confirmed',
      reason: 'The loop condition excludes `end`.',
    },
    {
      finding: {
        path: 'src/range.ts',
        line: 3,
        severity: 'medium',
        title: 'Missing input check',
        reasoning: 'x',
      },
      verdict: 'refuted',
      reason: 'The caller validates both arguments.',
    },
  ],
};

export function sampleInput(overrides: Partial<ReviewReportInput> = {}): ReviewReportInput {
  const outcome: ReviewOutcome = {
    status: 'ran',
    reviewer: 'claude',
    refuter: 'codex',
    summary: 'Makes `range` take an inclusive end and drops the step argument.',
    risk: {
      level: 'medium',
      riskiest: [
        { path: 'src/range.ts', why: 'every caller relies on the end bound' },
        { path: 'upstream:lodash/range.js', why: 'compared against lodash semantics' },
      ],
    },
    findings: [offByOne, staleDocs],
    refuted: 1,
    unverified: 0,
    usage: { calls: 4, inputTokens: 30_000, outputTokens: 2_400, costUsd: 0.42 },
  };
  const all = { ...{ outcome, external: [coderabbit] }, ...overrides };
  return {
    forge: fakeSite,
    head,
    number: 5,
    verdict: 'needs-decision',
    files: [{ path: 'src/range.ts', added: [], removed: [], addedLines: [12, 13] }],
    judged: judgedOf([all.outcome, ...all.external]),
    ...all,
  };
}

function judgedOf(outcomes: ReviewOutcome[]) {
  const context = { origin: 'human', areas: [] };
  return judge(outcomes.flatMap(reviewOutcomeFindings), { context, head }).findings;
}
