import { decideVerify, type DiffIndicatorReport, type GainsOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { verifyReport } from './index.ts';
import { head, quality, sampleInput } from './report.fixtures.ts';

const sized = (id: string, unit: string, base: number, value: number): DiffIndicatorReport => ({
  ...{ id, summary: id, direction: 'down', unit, value, tolerance: null, target: 0 },
  ...{ best: value, drawdown: 0, trend: null, status: 'ok', base, baseStatus: 'ok' },
  ...{ signals: [], informational: true, kind: 'size' },
});

const measured = quality([
  sized('metrics/code-lines', 'lines', 4000, 4400),
  sized('complexity/cyclomatic-total', 'cyclomatic', 400, 445),
]);

const command = { kind: 'command', name: 'behavior', path: 'src/main.rs', line: 27 } as const;
const test = { kind: 'test', name: 'reads routes', path: 'tests/behavior.rs', line: 9 } as const;
const flag = { kind: 'flag', name: '--json', path: 'src/main.rs', line: 40 } as const;

function verify(gains: GainsOutcome) {
  const outcome = decideVerify({
    ...{ quality: measured, checks: [], transition: [] },
    verdicts: { context: { origin: 'human', areas: [] }, head },
    tradeoff: { policy: {}, weights: {}, change: [], gains },
  });
  return { outcome, report: verifyReport({ ...sampleInput(), outcome, quality: measured }) };
}

describe('the gains of the trade-off', () => {
  it('counts what the change adds and removes per kind, with where each is', () => {
    const { report } = verify({ status: 'measured', added: [command, test], removed: [flag] });
    expect(report).toContain('**Gains:** commands +1, flags −1, behavior tests +1.');
    expect(report).toContain('| commands | +1 | 0 |');
    expect(report).toContain('| flags | +0 | −1 |');
    expect(report).toMatch(/- added command `behavior` at \[`src\/main.rs:27`\]\(.+#L27\)/);
    expect(report).toContain('- removed flag `--json` (was `src/main.rs:40`)');
  });

  it('lets an untyped pull request grow only as far as its gains explain', () => {
    const { outcome, report } = verify({ status: 'measured', added: [command, test], removed: [] });
    expect(outcome.tradeoff?.sizing).toMatchObject({
      relative: true,
      growth: 1.025,
      explained: { lines: 100, of: 400, gains: 2 },
    });
    expect(report).toContain(
      'an untyped human pull request gains commands +1, behavior tests +1, explaining 100 of 400 added lines at 50 a gain',
    );
  });

  it('scores an untyped pull request without gains by its absolute deltas', () => {
    const { outcome, report } = verify({ status: 'measured', added: [], removed: [] });
    expect(outcome.tradeoff?.sizing?.relative).toBe(false);
    expect(report).toContain(
      '**Gains:** no entry point, behavior test, or claim added or removed.',
    );
  });

  it('raises untested capability for entry points added without a behavior test', () => {
    const { outcome } = verify({ status: 'measured', added: [command], removed: [] });
    expect(outcome.findings).toContainEqual(
      expect.objectContaining({
        kind: 'tradeoff/untested-capability',
        effect: 'inform',
        message:
          'Adds 1 entry point(s) without a behavior test: command `behavior` (`src/main.rs:27`)',
      }),
    );
  });

  it('says why the gains were not measured', () => {
    const { report } = verify({ status: 'skipped', added: [], removed: [], reason: 'no engine' });
    expect(report).toContain('**Gains:** not measured (no engine).');
  });
});
