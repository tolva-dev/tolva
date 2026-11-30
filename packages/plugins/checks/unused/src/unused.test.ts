import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem, type ToolRequirement, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { knipOutput } from './knip.fixtures.ts';
import { knipSafeTool, knipTool, parseKnipJson, unused } from './index.ts';

const pnpm: Ecosystem = {
  id: 'javascript',
  lockfiles: [{ path: 'pnpm-lock.yaml', packageManager: 'pnpm' }],
  commands: [{ packageManager: 'pnpm', tool: 'pnpm', syncLockfile: () => [] }],
};

async function check(tools: ToolSource, config: unknown = {}, files = {}) {
  return runCheck({
    modules: [unused],
    fs: memoryFs(files),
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

  it.each([
    [{}, knipSafeTool],
    [{ runRepositoryConfigs: false }, knipSafeTool],
    [{ runRepositoryConfigs: true }, knipTool],
  ])('runs knip safe unless the repository opts into its configs (%o)', async (config, tool) => {
    const ran: ToolRequirement[] = [];
    const tools = toolsOf({ knip: knipOutput });
    await check({ ...tools, run: async (t) => (ran.push(t), tools.run(t)) }, config);
    expect(ran).toEqual([tool]);
  });

  it('is skipped when pnpm-workspace.yaml names files knip would run', async () => {
    const files = { 'pnpm-workspace.yaml': 'packages: [a]\ninclude:\n  ./catalog.mjs: true\n' };
    const report = await check(toolsOf({ knip: knipOutput }), {}, files);
    expect(report.modules[0]?.reason).toBe(
      'knip failed: pnpm-workspace.yaml has an include, whose files knip runs; set modules.unused.runRepositoryConfigs: true to run knip anyway',
    );
  });

  it('is skipped with the reason when knip is missing', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules[0]?.reason).toBe('knip 6.49.0 is not installed');
  });

  it.each([
    [['javascript'], true],
    [['rust'], true],
    [['python'], false],
  ])('applies to %o: %s', (languages, applies) => {
    expect(unused.appliesTo({ ...noFacts, languages })).toBe(applies);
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
