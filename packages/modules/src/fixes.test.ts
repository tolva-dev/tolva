import { planFixes, runCheck, type Ecosystem, type Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { actions } from './actions/index.ts';
import { noFacts } from './check.fixtures.ts';
import { ci } from './ci/index.ts';
import { rewriteCommand } from './ci/fixes.ts';
import { memoryFs } from './fs.fixtures.ts';
import { repository } from './repository/index.ts';

const gems: Ecosystem = { id: 'gems', updateEcosystems: { bundler: 'bundler' } };

const workflow = [
  'on: push',
  'jobs:',
  '  a:',
  '    runs-on: ubuntu-20.04',
  '    steps:',
  '      - uses: actions/checkout@v7',
  '      - run: echo "::set-output name=version::1.2.3"',
  '      - uses: actions/setup-node@v5 # keep',
].join('\n');

async function fixed(
  files: Record<string, string>,
  facts = noFacts,
  resolve: (action: string, ref: string) => Promise<string | undefined> = async (_a, ref) =>
    `sha-${ref}`,
) {
  const fs = memoryFs(files);
  const modules = [actions, ci, repository];
  const report = await runCheck({ modules, fs, facts, ecosystems: [gems] });
  const signals = report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
  return planFixes(modules, signals, { fs, facts, resolveActionRef: resolve });
}

describe('deterministic fixes', () => {
  it('pins actions, rewrites disabled commands, and replaces retired runners in one file', async () => {
    const { edits, results } = await fixed(
      { '.github/workflows/ci.yml': workflow, LICENSE: '', 'README.md': '' },
      { ...noFacts, ci: ['github-actions'] },
    );
    const ci = edits.find((edit) => edit.path === '.github/workflows/ci.yml')?.content ?? '';
    expect(ci).toContain('runs-on: ubuntu-24.04');
    expect(ci).toContain('- uses: actions/checkout@sha-v7 # v7');
    expect(ci).toContain('- run: echo "version=1.2.3" >> "$GITHUB_OUTPUT"');
    expect(
      results
        .filter((r) => r.status === 'fixed')
        .map((r) => r.rule)
        .sort(),
    ).toEqual([
      'actions/unpinned-action',
      'actions/unpinned-action',
      'ci/deprecated-workflow-command',
      'ci/retired-runner',
      'repository/uncovered-ecosystem',
    ]);
  });

  it('adds missing ecosystems to the Dependabot config, keeping its existing entries', async () => {
    const dependabot =
      'version: 2\nupdates:\n  # npm first\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: daily\n';
    const { edits } = await fixed(
      { '.github/dependabot.yml': dependabot, LICENSE: '', 'README.md': '' },
      { ...noFacts, packageManagers: ['npm', 'bundler'] },
    );
    const content = edits[0]?.content ?? '';
    expect(content).toContain('# npm first');
    expect(content).toContain('- package-ecosystem: bundler');
    expect(content).toContain('interval: weekly');
  });

  it('creates a Dependabot config when there is none, and leaves unfixable signals alone', async () => {
    const { edits, results } = await fixed(
      { 'main.rb': '' },
      { ...noFacts, packageManagers: ['bundler'] },
    );
    expect(edits).toEqual([
      {
        path: '.github/dependabot.yml',
        content: expect.stringContaining('package-ecosystem: bundler'),
      },
    ]);
    expect(results.find((r) => r.rule === 'repository/missing-license')?.status).toBe('unfixable');
  });

  it('does not pin when the reference cannot be resolved', async () => {
    const { results } = await fixed(
      { '.github/workflows/ci.yml': workflow },
      { ...noFacts, ci: ['github-actions'] },
      async () => undefined,
    );
    expect(
      results.filter((r) => r.rule === 'actions/unpinned-action').map((r) => r.status),
    ).toEqual(['unfixable', 'unfixable']);
  });
});

describe('rewriteCommand', () => {
  it.each([
    ['echo "::save-state name=pid::42"', 'echo "pid=42" >> "$GITHUB_STATE"'],
    ["  run: echo '::set-env name=A::b'", '  run: echo "A=b" >> "$GITHUB_ENV"'],
    ['echo ::add-path::/opt/bin', 'echo "/opt/bin" >> "$GITHUB_PATH"'],
  ])('rewrites %s', (line, expected) => {
    expect(rewriteCommand(line)).toBe(expected);
  });

  it.each([
    'echo hello',
    'echo "::warning::careful"',
    'echo "::set-output value"',
    'echo "::set-output name=x',
  ])('leaves %s alone', (line) => {
    expect(rewriteCommand(line)).toBeUndefined();
  });
});
