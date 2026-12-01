import { describe, expect, it } from 'vitest';
import { runCheck, type Signal, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, reportsOf, toolsOf } from '@tolva/core/testing';
import { golangciOutput, recordedGo } from './golangci-lint.fixtures.ts';
import { recordedPython, ruffOutput } from './ruff.fixtures.ts';
import { failureOf, golangciLintTool, lint, ruffFinding } from './index.ts';

const facts = { ...noFacts, languages: ['go', 'python'] };
const files = { ...recordedPython, ...recordedGo };
const recorded = toolsOf({ ruff: ruffOutput, 'golangci-lint': golangciOutput });

async function checkOf(tools: ToolSource, extra = {}) {
  return runCheck({ modules: [lint], fs: memoryFs(files), facts, tools, ...extra });
}

async function signalsOf(tools: ToolSource, extra = {}) {
  const report = await checkOf(tools, extra);
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

async function fixed(signal: Signal | undefined, given: Record<string, string> = files) {
  if (!signal) throw new Error('no signal');
  const steps = await ruffFinding.fix?.(signal, { fs: memoryFs(given), facts: noFacts });
  return steps?.[0] && 'content' in steps[0] ? steps[0].content : undefined;
}

const summary = (s: Signal) => [s.value.code, s.location?.startLine, s.severity, s.fixable];

describe('lint module', () => {
  it('reports ruff findings, deterministic where ruff marks its fix safe', async () => {
    const signals = (await signalsOf(recorded)).filter((s) => s.rule === 'lint/ruff');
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
  });

  it('applies ruff’s safe fixes, columns counted in characters', async () => {
    const signals = (await signalsOf(recorded)).filter((s) => s.rule === 'lint/ruff');
    const [unusedOs, , , list, , , , afterUmlaut] = signals;
    expect((await fixed(unusedOs))?.startsWith('import sys\n')).toBe(true);
    expect((await fixed(list))?.split('\n')[5]).toBe('def total(values: list[int]) -> int:');
    expect((await fixed(afterUmlaut))?.split('\n')[21]).toBe('def grüße(names: list[str]) -> str:');
  });

  it('applies every safe fix in one run, as the first pass of ruff --fix does', async () => {
    const safe = (await signalsOf(recorded)).filter(
      (s) => s.rule === 'lint/ruff' && s.fixable === 'deterministic',
    );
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

  it('reports golangci-lint issues and applies a single suggested fix', async () => {
    const signals = (await signalsOf(recorded)).filter((s) => s.rule === 'lint/golangci-lint');
    expect(signals.map(summary)).toEqual([
      ['ineffassign', 11, 'low', 'agent'],
      ['staticcheck', 18, 'medium', 'deterministic'],
      ['errcheck', 10, 'medium', 'agent'],
      ['errcheck', 11, 'medium', 'agent'],
    ]);
    expect((await fixed(signals[1]))?.split('\n')[17]).toBe('\treturn strings.Contains(s, "a")');
  });

  it('does not fix a file that changed since the tool read it', async () => {
    const [unusedOs] = (await signalsOf(recorded)).filter((s) => s.rule === 'lint/ruff');
    expect(await fixed(unusedOs, { 'pkg/app.py': 'import json\n' })).toBeUndefined();
  });

  it('runs only the tools CI does not report in its SARIF', async () => {
    const finding = { ruleId: 'F401', security: false, severity: 'low' as const, message: 'm' };
    const ci = reportsOf({
      'tolva-findings': [{ ...finding, tool: 'ruff', uri: 'a.py', line: 1, stableKey: undefined }],
    });
    const rules = (await signalsOf(recorded, ci)).map((s) => s.rule);
    expect([...new Set(rules)]).toEqual(['lint/golangci-lint']);
  });

  it('runs the other linter when one is missing', async () => {
    const report = await checkOf(toolsOf({ ruff: ruffOutput }));
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'golangci-lint', reason: 'golangci-lint 2.15.0 is not installed' },
    ]);
  });

  it('fails golangci-lint, not the check, when the packages do not type-check', async () => {
    const broken = JSON.stringify({
      Issues: [
        {
          FromLinter: 'typecheck',
          Text: 'declared and not used: x',
          Pos: { Filename: 'a.go', Line: 1 },
        },
      ],
    });
    const report = await checkOf(toolsOf({ ruff: ruffOutput, 'golangci-lint': broken }));
    expect(report.modules[0]?.skippedProviders?.[0]?.reason).toBe(
      'failed: golangci-lint could not load the packages: declared and not used: x',
    );
  });

  it('does not apply without Python or Go', async () => {
    const report = await runCheck({ modules: [lint], fs: memoryFs({}), facts: noFacts });
    expect(report.modules).toEqual([{ id: 'lint', status: 'skipped', reason: 'not applicable' }]);
  });
});

describe('golangciLintTool', () => {
  it('never lets go.mod pick a toolchain, and downloads modules only when fetching', () => {
    expect(golangciLintTool.env).toEqual({ GOTOOLCHAIN: 'local' });
    expect(golangciLintTool.offlineEnv).toEqual({ GOPROXY: 'off' });
  });

  it('fails the provider with go’s reason', async () => {
    const tooNew =
      'level=error msg="go: go.mod requires go >= 1.27.9 (running go 1.27.1; GOTOOLCHAIN=local)\\n"';
    const tools: ToolSource = {
      missing: async () => undefined,
      run: async (tool) => ({
        exitCode: tool.name === 'golangci-lint' ? 3 : 0,
        stdout: tool.name === 'ruff' ? ruffOutput : '',
        stderr: tooNew,
        files: new Map(),
      }),
    };
    const report = await checkOf(tools);
    expect(report.modules[0]?.skippedProviders?.[0]?.reason).toBe(
      'failed: go: go.mod requires go >= 1.27.9 (running go 1.27.1; GOTOOLCHAIN=local)',
    );
  });
});

describe('failureOf', () => {
  it.each([
    [
      String.raw`level=error msg="Running error: context loading failed: failed to load packages: err: exit status 1: stderr: go: go.mod requires go >= 1.27.9 (running go 1.27.1; GOTOOLCHAIN=local)
"`,
      'Running error: context loading failed: failed to load packages: err: exit status 1: stderr: go: go.mod requires go >= 1.27.9 (running go 1.27.1; GOTOOLCHAIN=local)',
    ],
    ['', 'golangci-lint exited with 3'],
  ])('names why it failed', (stdout, expected) => {
    expect(failureOf(3, stdout)).toBe(expected);
  });
});
