import { describe, expect, it } from 'vitest';
import { runCheck, type ToolRequirement, type ToolSource } from '@tolva/core';
import { fedModule, memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { javascript } from '../index.ts';
import { knipOutput } from './knip.fixtures.ts';
import { knipSafeTool, knipTool, parseKnipJson } from './knip.ts';

const unused = fedModule('unused', 'unused/file', javascript);

async function check(tools: ToolSource, config: unknown = {}, files = {}) {
  return runCheck({
    modules: [unused],
    fs: memoryFs(files),
    facts: { ...noFacts, languages: ['typescript'], packageManagers: ['pnpm'] },
    ecosystems: [javascript],
    tools,
    config: { unused: config },
  });
}

describe('knip fed to the unused module', () => {
  it('feeds what knip reports to the unused rules', async () => {
    const report = await check(toolsOf({ knip: knipOutput }));
    const signals = report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
    const byName = (a: { name?: unknown }, b: { name?: unknown }) =>
      String(a.name).localeCompare(String(b.name));
    expect(signals.map((s) => s.value).toSorted(byName)).toEqual(
      parseKnipJson(knipOutput).toSorted(byName),
    );
    expect(unused.ignoreFiles?.map((file) => file.tool)).toEqual(['knip']);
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

  it('does not apply outside JavaScript and TypeScript', async () => {
    const report = await runCheck({ modules: [unused], fs: memoryFs({}), facts: noFacts });
    expect(report.modules[0]?.reason).toBe('not applicable');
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
