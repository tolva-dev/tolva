import { runCheck, type Module, type ToolSource } from '@tolva/core';
import { noFacts, toolsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../cli/io.fixtures.ts';
import {
  golangciOutput,
  recordedGo,
} from '../../../../plugins/ecosystems/go/src/golangci-lint/golangci-lint.fixtures.ts';
import {
  recordedPython,
  ruffOutput,
} from '../../../../plugins/ecosystems/python/src/ruff/ruff.fixtures.ts';
import { builtins } from './index.ts';

const lint = builtins.modules.find((module) => module.id === 'lint') as Module;

async function check(tools: ToolSource, languages = ['python', 'go']) {
  return runCheck({
    modules: [lint],
    fs: memoryFs({ ...recordedPython, ...recordedGo }),
    facts: { ...noFacts, languages },
    ecosystems: builtins.ecosystems,
    tools,
  });
}

const signalsOf = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));

/** Recorded from the lint check plugin before ruff and golangci-lint moved to their ecosystems. */
const recordedSignals = [
  [
    'lint/golangci-lint',
    '1ff4325a86aa2bff',
    'staticcheck: S1003: should use strings.Contains(s, "a") instead',
    18,
    'medium',
    'deterministic',
  ],
  [
    'lint/golangci-lint',
    '4cdbb4262443c622',
    'errcheck: Error return value of `os.Remove` is not checked',
    11,
    'medium',
    'agent',
  ],
  [
    'lint/golangci-lint',
    '6ea672a31251d12e',
    'ineffassign: ineffectual assignment to x',
    11,
    'low',
    'agent',
  ],
  [
    'lint/golangci-lint',
    'f2c8053326d51c51',
    'errcheck: Error return value of `f.Close` is not checked',
    10,
    'medium',
    'agent',
  ],
  [
    'lint/ruff',
    '108f0458965c6cdf',
    'UP006: Use `list` instead of `List` for type annotation',
    6,
    'low',
    'deterministic',
  ],
  [
    'lint/ruff',
    '15146412b1205ebf',
    'E711: Comparison to `None` should be `cond is None`',
    10,
    'low',
    'agent',
  ],
  [
    'lint/ruff',
    '4c130b1d2e379e32',
    'UP035: `typing.List` is deprecated, use `list` instead',
    3,
    'low',
    'agent',
  ],
  [
    'lint/ruff',
    '5621e98e9c02a447',
    'UP006: Use `list` instead of `List` for type annotation',
    22,
    'low',
    'deterministic',
  ],
  [
    'lint/ruff',
    '5a7c5f005b35e84d',
    'B006: Do not use mutable data structures for argument defaults',
    15,
    'medium',
    'agent',
  ],
  ['lint/ruff', '9d21acc4dc60275b', 'E722: Do not use bare `except`', 18, 'low', 'agent'],
  ['lint/ruff', 'a948053044ff3284', 'F401: `os` imported but unused', 1, 'medium', 'deterministic'],
  [
    'lint/ruff',
    'efcbe301ea7e8791',
    'F401: `sys` imported but unused',
    2,
    'medium',
    'deterministic',
  ],
];

describe('lint module over the built-in ecosystems', () => {
  it('reports what ruff and golangci-lint find, with the fingerprints it had in the check plugin', async () => {
    const report = await check(toolsOf({ ruff: ruffOutput, 'golangci-lint': golangciOutput }));
    expect(report.modules).toEqual([{ id: 'lint', status: 'ran' }]);
    const found = signalsOf(report).map((s) => [
      s.rule,
      s.fingerprint,
      s.message,
      s.location?.startLine ?? null,
      s.severity,
      s.fixable,
    ]);
    expect(found.toSorted()).toEqual(recordedSignals);
  });

  it('lists the rules and ignore files the ecosystems join to it', () => {
    expect(lint.rules.map((rule) => rule.id)).toEqual(['lint/ruff', 'lint/golangci-lint']);
    expect(lint.ignoreFiles?.map((file) => file.tool)).toEqual(['ruff']);
  });

  it('runs the other linter when one is missing', async () => {
    const report = await check(toolsOf({ ruff: ruffOutput }));
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'golangci-lint', reason: 'golangci-lint 2.15.0 is not installed' },
    ]);
  });

  it('does not apply without Python or Go', async () => {
    const report = await check(toolsOf({}), ['rust']);
    expect(report.modules).toEqual([{ id: 'lint', status: 'skipped', reason: 'not applicable' }]);
  });
});
