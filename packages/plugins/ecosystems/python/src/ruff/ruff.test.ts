import { describe, expect, it } from 'vitest';
import { runCheck, type Signal, type ToolSource } from '@tolva/core';
import { joinedModule, memoryFs, noFacts, reportsOf, toolsOf } from '@tolva/core/testing';
import { python } from '../index.ts';
import { recordedPython, ruffOutput } from './ruff.fixtures.ts';
import { ruffTool } from './index.ts';

const lint = joinedModule('lint', [python]);
const files = recordedPython;
const recorded = toolsOf({ ruff: ruffOutput });

async function checkOf(tools: ToolSource, extra = {}) {
  const facts = { ...noFacts, languages: ['python'] };
  return runCheck({ modules: [lint], fs: memoryFs(files), facts, tools, ...extra });
}

async function signalsOf(tools: ToolSource, extra = {}) {
  const report = await checkOf(tools, extra);
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

async function fixed(signal: Signal | undefined, given: Record<string, string> = files) {
  if (!signal) throw new Error('no signal');
  const rule = lint.rules.find((each) => each.id === 'lint/ruff');
  const steps = await rule?.fix?.(signal, { fs: memoryFs(given), facts: noFacts });
  return steps?.[0] && 'content' in steps[0] ? steps[0].content : undefined;
}

const summary = (s: Signal) => [s.value.code, s.location?.startLine, s.severity, s.fixable];

describe('ruff joined to the lint module', () => {
  it('reports ruff findings, deterministic where ruff marks its fix safe', async () => {
    const signals = await signalsOf(recorded);
    expect(signals.map(summary)).toEqual([
      ['F401', 1, 'medium', 'deterministic'],
      ['F401', 2, 'medium', 'deterministic'],
      ['UP035', 3, 'low', 'agent'],
      ['UP006', 6, 'low', 'deterministic'],
      ['E711', 10, 'low', 'agent'],
      ['B006', 15, 'medium', 'agent'],
      ['E722', 18, 'low', 'agent'],
      ['UP006', 22, 'low', 'deterministic'],
    ]);
    expect(new Set(signals.map((s) => [s.module, s.rule].join(' ')))).toEqual(
      new Set(['lint lint/ruff']),
    );
  });

  it('applies ruff’s safe fixes, columns counted in characters', async () => {
    const [unusedOs, , , list, , , , afterUmlaut] = await signalsOf(recorded);
    expect((await fixed(unusedOs))?.startsWith('import sys\n')).toBe(true);
    expect((await fixed(list))?.split('\n')[5]).toBe('def total(values: list[int]) -> int:');
    expect((await fixed(afterUmlaut))?.split('\n')[21]).toBe('def grüße(names: list[str]) -> str:');
  });

  it('applies every safe fix in one run, as the first pass of ruff --fix does', async () => {
    const safe = (await signalsOf(recorded)).filter((s) => s.fixable === 'deterministic');
    const app = await safe.reduce(
      async (content, signal) => (await fixed(signal, { 'pkg/app.py': await content })) ?? '',
      Promise.resolve(recordedPython['pkg/app.py'] ?? ''),
    );
    expect(app.split('\n').slice(0, 4)).toEqual([
      'from typing import List',
      '',
      '',
      'def total(values: list[int]) -> int:',
    ]);
    expect(app).toContain('def grüße(names: list[str]) -> str:');
  });

  it('does not fix a file that changed since the tool read it', async () => {
    const [unusedOs] = await signalsOf(recorded);
    expect(await fixed(unusedOs, { 'pkg/app.py': 'import json\n' })).toBeUndefined();
  });

  it('does not run when CI reports ruff in its SARIF', async () => {
    const finding = { ruleId: 'F401', security: false, severity: 'low' as const, message: 'm' };
    const ci = reportsOf({
      'tolva-findings': [{ ...finding, tool: 'ruff', uri: 'a.py', line: 1, stableKey: undefined }],
    });
    expect(await signalsOf(recorded, ci)).toEqual([]);
  });

  it('joins ruff’s ignore files to the module', () => {
    expect(lint.ignoreFiles?.map((file) => file.tool)).toEqual(['ruff']);
  });

  it('is skipped with the reason when ruff is missing', async () => {
    const report = await checkOf(toolsOf({}));
    expect(report.modules[0]?.reason).toBe('ruff 0.17.6 is not installed');
  });
});

describe('ruffTool', () => {
  it('writes no cache into the checkout and ignores the machine’s gitignore', () => {
    expect(ruffTool.run).toEqual(expect.arrayContaining(['--no-cache', '--no-respect-gitignore']));
  });
});
