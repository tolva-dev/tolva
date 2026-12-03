import { describe, expect, it } from 'vitest';
import { runCheck, type Signal, type ToolSource } from '@tolva/core';
import { joinedModule, memoryFs, noFacts, reportsOf, toolsOf } from '@tolva/core/testing';
import { go } from '../index.ts';
import { golangciOutput, recordedGo } from './golangci-lint.fixtures.ts';
import { failureOf, golangciLintTool } from './index.ts';

const lint = joinedModule('lint', [go]);
const recorded = toolsOf({ 'golangci-lint': golangciOutput });

async function checkOf(tools: ToolSource, extra = {}) {
  const facts = { ...noFacts, languages: ['go'] };
  return runCheck({ modules: [lint], fs: memoryFs(recordedGo), facts, tools, ...extra });
}

async function signalsOf(tools: ToolSource, extra = {}) {
  const report = await checkOf(tools, extra);
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

async function fixed(signal: Signal | undefined) {
  if (!signal) throw new Error('no signal');
  const rule = lint.rules.find((each) => each.id === 'lint/golangci-lint');
  const steps = await rule?.fix?.(signal, { fs: memoryFs(recordedGo), facts: noFacts });
  return steps?.[0] && 'content' in steps[0] ? steps[0].content : undefined;
}

const summary = (s: Signal) => [s.value.code, s.location?.startLine, s.severity, s.fixable];

const failingWith = (stderr: string, stdout = ''): ToolSource => ({
  missing: async () => undefined,
  run: async () => ({ exitCode: 3, stdout, stderr, files: new Map() }),
});

describe('golangci-lint joined to the lint module', () => {
  it('reports golangci-lint issues and applies a single suggested fix', async () => {
    const signals = await signalsOf(recorded);
    expect(signals.map(summary)).toEqual([
      ['ineffassign', 11, 'low', 'agent'],
      ['staticcheck', 18, 'medium', 'deterministic'],
      ['errcheck', 10, 'medium', 'agent'],
      ['errcheck', 11, 'medium', 'agent'],
    ]);
    expect(new Set(signals.map((s) => `${s.module} ${s.rule}`))).toEqual(
      new Set(['lint lint/golangci-lint']),
    );
    expect((await fixed(signals[1]))?.split('\n')[17]).toBe('\treturn strings.Contains(s, "a")');
  });

  it('does not run when CI reports golangci-lint in its SARIF', async () => {
    const finding = { ruleId: 'errcheck', security: false, severity: 'low' as const, message: 'm' };
    const sarif = { ...finding, tool: 'golangci-lint', uri: 'a.go', line: 1, stableKey: undefined };
    const ci = reportsOf({ 'tolva-findings': [sarif] });
    expect(await signalsOf(recorded, ci)).toEqual([]);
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
    const report = await checkOf(toolsOf({ 'golangci-lint': broken }));
    expect(report.modules[0]?.reason).toBe(
      'golangci-lint failed: golangci-lint could not load the packages: declared and not used: x',
    );
  });

  it('is skipped with the reason when golangci-lint is missing', async () => {
    const report = await checkOf(toolsOf({}));
    expect(report.modules[0]?.reason).toBe('golangci-lint 2.15.0 is not installed');
  });
});

describe('golangciLintTool', () => {
  it('never reads the repository’s configuration', () => {
    expect(golangciLintTool.run.slice(0, 2)).toEqual(['run', '--no-config']);
  });

  it('never lets go.mod pick a toolchain, and downloads modules only when fetching', () => {
    expect(golangciLintTool.env).toEqual({ GOTOOLCHAIN: 'local' });
    expect(golangciLintTool.offlineEnv).toEqual({ GOPROXY: 'off' });
  });

  it('fails the provider with go’s reason', async () => {
    const tooNew =
      'level=error msg="go: go.mod requires go >= 1.27.9 (running go 1.27.1; GOTOOLCHAIN=local)\\n"';
    const report = await checkOf(failingWith(tooNew));
    expect(report.modules[0]?.reason).toBe(
      'golangci-lint failed: go: go.mod requires go >= 1.27.9 (running go 1.27.1; GOTOOLCHAIN=local)',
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
