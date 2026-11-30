import {
  decideVerify,
  type DiffIndicatorReport,
  type DiffReport,
  type DiffSignal,
} from '@tolva/core';
import type { ReportInput } from './input.ts';
import { fakeSite } from '../../../../runtime/forge/forge.fixtures.ts';

export const head = 'c3f8bb0'.padEnd(40, '0');

export function signal(rule: string, path: string, line: number): DiffSignal {
  return {
    rule,
    module: 'sample',
    severity: 'medium',
    target: { kind: 'file', id: path },
    location: { path, startLine: line },
    message: `${rule} at line ${line}`,
    value: {},
    fingerprint: `${rule}:${path}:${line}`,
    fixable: 'none',
    diff: 'new',
  };
}

export function indicator(
  id: string,
  base: number,
  value: number,
  signals: DiffSignal[] = [],
): DiffIndicatorReport {
  const status = value - base > 3 ? 'breach' : 'ok';
  return {
    ...{ id, summary: id, direction: 'down', unit: 'signals', value, tolerance: 3, target: 0 },
    ...{ best: base, drawdown: value - base, trend: null, status, base, baseStatus: 'ok', signals },
  };
}

export function quality(indicators: DiffIndicatorReport[]): DiffReport {
  return {
    base: 'b'.repeat(40),
    modules: [],
    resolved: [],
    aspects: [{ id: 'maintainability', weight: 'normal', indicators }],
  };
}

/** A change that breaches an indicator, misses patch coverage, and goes over its budget. */
export function sampleInput(): ReportInput {
  const signals = [
    signal('complexity/function-length', 'src/report.ts', 12),
    signal('complexity/function-length', 'src/limit.ts', 40),
    signal('security/unpinned-action', '.github/workflows/ci.yml', 6),
  ];
  const measured = quality([
    indicator('complexity/function-length', 1, 6, signals.slice(0, 2)),
    indicator('security/unpinned-action', 0, 1, signals.slice(2)),
    indicator('docs/broken-links', 0, 0),
  ]);
  const checks = [
    { name: 'test', conclusion: 'success' as const, url: 'https://github.com/o/r/actions/runs/1' },
    { name: 'lint', conclusion: 'success' as const },
  ];
  const patchCoverage = {
    ...{ status: 'fail' as const, percent: 75, covered: 15, total: 20, threshold: 80 },
    uncovered: [{ path: 'src/report.ts', lines: [3, 4, 5, 9, 14] }],
  };
  const transition = [
    { check: 'diff-budget' as const, message: '1240 changed lines exceed the budget of 1000' },
  ];
  const outcome = decideVerify({
    ...{ quality: measured, checks, transition, patchCoverage },
    verdicts: { context: { origin: 'human', areas: [] }, head },
  });
  return {
    ...{ outcome, quality: measured, forge: fakeSite, head, base: 'b'.repeat(40) },
    ...{ origin: 'human', checks, number: 5, policy: { ref: 'main', sha: 'd'.repeat(40) } },
    change: {
      budget: 1000,
      files: [
        {
          path: 'src/report.ts',
          added: 900,
          removed: 40,
          generated: false,
          counted: true,
          test: false,
          deleted: false,
          area: 'cli',
        },
        {
          path: 'src/report.test.ts',
          added: 300,
          removed: 0,
          generated: false,
          counted: false,
          test: true,
          deleted: false,
          area: 'cli',
        },
        {
          path: 'pnpm-lock.yaml',
          added: 500,
          removed: 20,
          generated: true,
          counted: false,
          test: false,
          deleted: false,
          area: 'other',
        },
      ],
    },
  };
}
