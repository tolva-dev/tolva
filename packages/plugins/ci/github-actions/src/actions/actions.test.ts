import { runCheck, type Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../check.fixtures.ts';
import { actions } from './index.ts';

const facts = { languages: [], packageManagers: [], testRunners: [], ci: ['github-actions'] };
const sha = 'a'.repeat(40);

async function signals(files: Record<string, string>, rule?: string): Promise<Signal[]> {
  const report = await runCheck({ modules: [actions], fs: memoryFs(files), facts });
  return report.aspects
    .flatMap((aspect) => aspect.indicators.flatMap((indicator) => indicator.signals))
    .filter((signal) => (rule ? signal.rule === rule : signal.rule !== 'actions/missing-timeout'));
}

const ci = `on: push
permissions:
  contents: read
jobs:
  test:
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@${sha} # v7
      - uses: ./local-action
      - uses: docker://alpine:3
      - uses: actions/checkout@main
      - uses: 'github/codeql-action/init'
`;

describe('actions/unpinned-action', () => {
  it('reports tag, branch, and missing references but not SHAs, local, or docker actions', async () => {
    const found = await signals({ '.github/workflows/ci.yml': ci });
    expect(found.map((s) => [s.location?.startLine, s.value])).toEqual([
      [7, { action: 'actions/checkout', ref: 'v7' }],
      [11, { action: 'actions/checkout', ref: 'main' }],
      [12, { action: 'github/codeql-action/init', ref: '' }],
    ]);
    expect(new Set(found.map((s) => s.fingerprint)).size).toBe(3);
    expect(found[2]?.message).toBe('github/codeql-action/init has no version');
  });
});

describe('actions/missing-permissions', () => {
  it('reports jobs without permissions when the workflow declares none', async () => {
    const workflow = 'on: push\njobs:\n  a:\n    steps: []\n  b:\n    permissions: {}\n';
    const [found] = await signals({ '.github/workflows/a.yaml': workflow });
    expect(found).toMatchObject({ rule: 'actions/missing-permissions', value: { jobs: ['a'] } });
    expect(found?.location).toEqual({ path: '.github/workflows/a.yaml', startLine: 2 });
  });

  it('ignores workflows with top-level or full job permissions, and unparsable files', async () => {
    const files = {
      '.github/workflows/top.yml': ci.replaceAll(/uses: .*/g, 'run: true'),
      '.github/workflows/jobs.yml': 'on: push\njobs:\n  a:\n    permissions: {}\n',
      '.github/workflows/broken.yml': 'on: [',
      '.github/workflows/scalar.yml': 'just text',
    };
    expect(await signals(files)).toEqual([]);
  });
});

describe('actions/pull-request-target-checkout', () => {
  const checkout = `permissions: {}
jobs:
  a:
    steps:
      - uses: actions/checkout@${sha}
        with:
          ref: \${{ github.event.pull_request.head.sha }}
`;

  it.each([
    ['a string', 'on: pull_request_target\n'],
    ['a list', 'on: [push, pull_request_target]\n'],
    ['a map', 'on:\n  pull_request_target:\n    types: [opened]\n'],
  ])('reports checkouts of the pull request head when triggered by %s', async (_, trigger) => {
    const [found] = await signals({ '.github/workflows/pr.yml': trigger + checkout });
    expect(found).toMatchObject({ rule: 'actions/pull-request-target-checkout', severity: 'high' });
  });

  it('ignores pull_request workflows and pull_request_target without a head checkout', async () => {
    const files = {
      '.github/workflows/pr.yml': `on: pull_request\n${checkout}`,
      '.github/workflows/label.yml':
        'on: pull_request_target\npermissions: {}\njobs:\n  a:\n    steps: []\n',
    };
    expect(await signals(files)).toEqual([]);
  });
});

describe('actions module', () => {
  it('applies only to repositories using GitHub Actions', () => {
    expect(actions.appliesTo(facts)).toBe(true);
    expect(actions.appliesTo({ ...facts, ci: ['circleci'] })).toBe(false);
  });
});

describe('actions/expression-injection', () => {
  it('reports untrusted event fields expanded in run scripts, not in env or with', async () => {
    const workflow = [
      'on: issues',
      'jobs:',
      '  triage:',
      '    steps:',
      '      - run: echo "${{ github.event.issue.title }}"',
      '      - run: |',
      '          echo ${{ github.sha }}',
      '          git checkout ${{ github.head_ref }}',
      '      - env:',
      '          BODY: ${{ github.event.issue.body }}',
      '        run: echo "$BODY"',
      '      - uses: actions/github-script@v8',
      '        with:',
      '          script: console.log(${{ toJSON(github.event.comment.body) }})',
    ].join('\n');
    const found = await signals(
      { '.github/workflows/triage.yml': workflow },
      'actions/expression-injection',
    );
    expect(found.map((s) => [s.location?.startLine, s.value.expression])).toEqual([
      [5, 'github.event.issue.title'],
      [8, 'github.head_ref'],
    ]);
    expect(found[0]?.severity).toBe('high');
  });
});

describe('actions/missing-timeout', () => {
  it('reports jobs without timeout-minutes, skipping reusable workflow calls', async () => {
    const workflow = [
      'on: push',
      'jobs:',
      '  lint:',
      '    timeout-minutes: 10',
      '    steps: []',
      '  test:',
      '    steps: []',
      '  release:',
      '    uses: ./.github/workflows/release.yml',
    ].join('\n');
    const found = await signals(
      { '.github/workflows/ci.yml': workflow },
      'actions/missing-timeout',
    );
    expect(found.map((s) => [s.location?.startLine, s.value.jobs])).toEqual([[2, ['test']]]);
    expect(
      await signals(
        { '.github/workflows/ci.yml': 'on: push\njobs:\n  a:\n    timeout-minutes: 5\n' },
        'actions/missing-timeout',
      ),
    ).toEqual([]);
  });
});
