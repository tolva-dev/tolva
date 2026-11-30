import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { knipOutput } from './knip.fixtures.ts';
import { parseKnipJson, unused } from './index.ts';

const pnpm: Ecosystem = {
  id: 'javascript',
  lockfiles: [{ path: 'pnpm-lock.yaml', packageManager: 'pnpm' }],
  commands: [{ packageManager: 'pnpm', tool: 'pnpm', syncLockfile: () => [] }],
};

async function check(tools: ToolSource, config: unknown = { runRepositoryConfigs: true }) {
  return runCheck({
    modules: [unused],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript'], packageManagers: ['pnpm'] },
    ecosystems: [pnpm],
    tools,
    config: { unused: config },
  });
}

const signals = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) =>
    a.indicators.flatMap((i) => i.signals.map((s) => [s.rule, s.message, s.fixable])),
  );

describe('unused module', () => {
  it('reports unused files, exports, and dependencies from recorded knip output', async () => {
    const report = await check(toolsOf({ knip: knipOutput }));
    expect(signals(report).toSorted()).toEqual([
      ['unused/dependency', 'left-pad in dependencies of package.json is unused', 'deterministic'],
      [
        'unused/dev-dependency',
        'chalk in devDependencies of package.json is unused',
        'deterministic',
      ],
      ['unused/export', 'type Unused is exported but not used', 'agent'],
      ['unused/export', 'unusedHelper is exported but not used', 'agent'],
      ['unused/file', 'src/orphan.ts is not used', 'agent'],
    ]);
  });

  it('is skipped until the repository opts into running its config files', async () => {
    const report = await check(toolsOf({ knip: knipOutput }), {});
    expect(report.modules).toEqual([
      {
        id: 'unused',
        status: 'skipped',
        reason: 'opt-in: set modules.unused.runRepositoryConfigs: true to run it',
      },
    ]);
  });

  it('is skipped with the reason when knip is missing', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules[0]?.reason).toBe('knip 6.49.0 is not installed');
  });

  it('applies to JavaScript and TypeScript only', () => {
    expect(unused.appliesTo({ ...noFacts, languages: ['javascript'] })).toBe(true);
    expect(unused.appliesTo({ ...noFacts, languages: ['rust'] })).toBe(false);
  });
});

describe('parseKnipJson', () => {
  it('reads the recorded output into items with locations', () => {
    expect(parseKnipJson(knipOutput)).toEqual([
      { kind: 'file', path: 'src/orphan.ts', name: 'src/orphan.ts' },
      { kind: 'dependency', path: 'package.json', name: 'left-pad', line: 6 },
      { kind: 'devDependency', path: 'package.json', name: 'chalk', line: 7 },
      { kind: 'export', path: 'src/lib.ts', name: 'unusedHelper', line: 2 },
      { kind: 'type', path: 'src/lib.ts', name: 'Unused', line: 3 },
    ]);
  });

  it('skips issue types it does not report and entries without a name', () => {
    const text = JSON.stringify({
      issues: [{ file: 'a.ts', unlisted: [{ name: 'x' }], exports: [{ line: 1 }] }],
    });
    expect(parseKnipJson(text)).toEqual([]);
  });
});
