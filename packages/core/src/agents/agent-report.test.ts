import {
  agentKindNames,
  aspects,
  type AgentKind,
  type AgentResults,
  type Aspect,
} from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { agentReply, agentReport, agentTask } from '../index.ts';

describe('agentReply', () => {
  it.each(agentKindNames)('accepts a valid %s reply', (kind) => {
    expect(agentReply(kind).safeParse(reply(kind)).success).toBe(true);
  });

  it.each(agentKindNames)('rejects a %s reply with an invalid result', (kind) => {
    expect(agentReply(kind).safeParse({ ...reply(kind), result: invalid[kind] }).success).toBe(
      false,
    );
  });

  it.each([
    ['an unknown status', { status: 'failed' }],
    ['a summary over 1,200 characters', { summary: 'a'.repeat(1201) }],
    ['an unknown blocker kind', { blockers: [{ kind: 'mood', detail: 'tired' }] }],
    ['an intent without its fields', { intents: [{ kind: 'suppress', reason: 'noise' }] }],
    ['a missing changes list', { changes: undefined }],
  ])('rejects %s', (_, override) => {
    expect(
      agentReply('repair-tests').safeParse({ ...reply('repair-tests'), ...override }).success,
    ).toBe(false);
  });
});

describe('agentReport', () => {
  const run = { agent: 'claude', rounds: 1, durationMs: 4800, usage: inputOutput() };
  const report = (kind: AgentKind) => ({
    ...reply(kind),
    schema: 'tolva.agent-report/v1',
    task: { id: '01JD', kind },
    run,
  });

  it.each(agentKindNames)('accepts a valid %s report', (kind) => {
    expect(agentReport(kind).safeParse(report(kind)).success).toBe(true);
  });

  it('rejects a report echoing another kind', () => {
    expect(agentReport('review').safeParse(report('refute')).success).toBe(false);
  });

  it('rejects a report without the runner fields', () => {
    expect(agentReport('review').safeParse({ ...report('review'), run: undefined }).success).toBe(
      false,
    );
  });
});

describe('agentTask', () => {
  const task = {
    schema: 'tolva.agent-task/v1',
    id: '01JD',
    kind: 'repair-tests',
    mode: 'edit',
    goal: 'Make the failing tests pass without weakening them.',
    instructions: '…',
    context: { repository: 'o/r', head: '9a1b', files: [], attachments: [] },
    constraints: ['no-test-weakening'],
    budget: { timeoutMs: 600000 },
    rounds: 2,
  };

  it('accepts a valid task', () => {
    expect(agentTask.safeParse(task).success).toBe(true);
  });

  it('rejects a mode its kind does not allow', () => {
    expect(agentTask.safeParse({ ...task, mode: 'judgment' }).success).toBe(false);
  });
});

const valid: AgentResults = {
  review: {
    risk: { level: 'low', riskiest: [{ path: 'src/a.ts', why: 'parses input' }] },
    findings: [
      {
        path: 'src/a.ts',
        line: 3,
        severity: 'high',
        title: 't',
        reasoning: 'r',
        reproduction: null,
        suggestion: null,
      },
    ],
  },
  'dependency-review': {
    risk: null,
    findings: [],
    upstream: { changes: 'docs only', touchesUsage: false },
  },
  refute: { verdict: 'refuted', reason: 'guarded above' },
  'draft-model': {
    purpose: { summary: 's', users: 'u', qualities: weights('normal'), nonGoals: 'n' },
    features: [{ id: 'order-cancel', title: 't', description: 'd', claims: ['c'] }],
    knowledge: { architecture: 'a', conventions: ['c'] },
  },
  'fix-signals': { resolved: ['3f9c'], remaining: [] },
  'repair-tests': { cause: 'rounding changed' },
  'resolve-conflicts': { files: [{ path: 'src/a.ts', kept: 'both', why: 'independent edits' }] },
  rank: { order: ['b', 'a'], reasons: [{ id: 'b', reason: 'serves the purpose first' }] },
  'triage-idea': {
    classification: 'duplicate',
    duplicateOf: 12,
    reproduction: null,
    rationale: 'Same as the export idea.',
  },
  'build-round': {
    summary: 'Export needs a format.',
    questions: [{ id: 'format', text: 'Which format?', options: ['CSV', 'JSON'] }],
    specDraft: {
      goal: 'Export orders.',
      scope: 'The orders list.',
      nonGoals: 'Imports.',
      acceptanceClaims: [{ feature: 'order-export', claim: 'exports CSV' }],
    },
    decisionsRecorded: ['Orders only'],
  },
  'draft-claim-cases': {
    cases: [
      {
        feature: 'order-cancel',
        claim: 'Cancelling an unknown id exits non-zero.',
        run: 'node bin/orders.js cancel nope',
        exit: 1,
        stdout: null,
        stderr: 'not found',
      },
    ],
    proposed: [],
  },
  'investigate-setup': {
    setup: 'make deps',
    smoke: [{ name: 'cli help', run: './bin/app --help', stdout: 'Usage' }],
  },
  'judge-case': { verdict: 'fail', reason: 'the error names no id', evidence: 'not found' },
  'plan-spec': {
    items: [
      {
        key: 'export-csv',
        title: 'Export orders as CSV',
        body: 'Add the CSV writer.',
        featureClaims: [{ feature: 'order-export', claim: 'exports CSV' }],
        dependsOn: [],
        workType: 'feature-slice',
        diffBudget: 300,
      },
    ],
  },
  'implement-plan': {
    claims: [{ feature: 'order-export', claim: 'exports CSV', evidence: 'csv.test.ts' }],
  },
  'reproduce-bug': {
    tests: [{ path: 'src/csv.test.ts', name: 'quotes commas' }],
    cause: 'commas are not quoted',
  },
  'classify-work': { workType: 'bug-fix', reason: 'the issue reports a crash' },
  'judge-tradeoff': { justified: 'yes', reason: 'the intent is to split the parser' },
  'draft-release-notes': { summary: 'Faster parsing.', lines: [{ pull: 3, text: 'Parse faster' }] },
};

function weights(weight: 'normal'): Record<Aspect, 'normal'> {
  return Object.fromEntries(aspects.map((aspect) => [aspect, weight])) as Record<Aspect, 'normal'>;
}

const invalid: Record<AgentKind, unknown> = {
  review: { findings: [{ path: 'src/a.ts', line: 0, severity: 'high', title: 't' }] },
  'dependency-review': { findings: [] },
  refute: { verdict: 'maybe', reason: 'r' },
  'draft-model': { purpose: valid['draft-model'].purpose, features: [{ id: 'Bad Id' }] },
  'fix-signals': { resolved: 'all' },
  'repair-tests': {},
  'resolve-conflicts': { files: [{ path: 'src/a.ts', kept: 'mine', why: 'w' }] },
  rank: { order: 'b,a' },
  'triage-idea': { classification: 'wish', duplicateOf: null, reproduction: null, rationale: 'r' },
  'build-round': {
    ...valid['build-round'],
    specDraft: { goal: 'g', scope: 's', nonGoals: 'n', acceptanceClaims: [{ feature: 'Bad Id' }] },
  },
  'draft-claim-cases': { cases: [{ feature: 'order-cancel', claim: 'c', run: 'x', exit: 1.5 }] },
  'investigate-setup': { setup: null, smoke: [{ name: 'help', run: 'x' }] },
  'judge-case': { verdict: 'maybe', reason: 'r', evidence: null },
  'plan-spec': { items: [] },
  'implement-plan': { claims: [{ feature: 'Bad Id', claim: 'c', evidence: 'e' }] },
  'reproduce-bug': { tests: [{ path: 'a.test.ts' }], cause: 'c' },
  'classify-work': { workType: 'bug-fix' },
  'judge-tradeoff': { justified: 'maybe', reason: 'r' },
  'draft-release-notes': { summary: 's', lines: [{ pull: 0, text: 't' }] },
};

function reply(kind: AgentKind) {
  return {
    status: 'done',
    summary: 'Done.',
    result: valid[kind],
    changes: [],
    blockers: [],
    intents: [],
  };
}

function inputOutput() {
  return { inputTokens: 21034, outputTokens: 1880, costUsd: 0.21 };
}
