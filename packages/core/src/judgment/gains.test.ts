import { describe, expect, it } from 'vitest';
import type { FeatureOutcome } from '../model/feature-diff.ts';
import { gainsFindings } from './gains-findings.ts';
import { diffBehavior, gainCounts, gainSummary, gainUnits, withClaims } from './gains.ts';

const file = (path: string, routes: string[], tests: string[] = []) => ({
  path,
  language: 'typescript',
  entries: routes.map((name, index) => ({
    kind: 'route' as const,
    name,
    framework: 'express',
    line: index + 1,
  })),
  tests: tests.map((name, index) => ({ name, line: index + 10 })),
});

describe('diffBehavior', () => {
  it('compares by kind and name over the tree, so a move is neither added nor removed', () => {
    const base = [file('a.ts', ['GET /a', 'GET /b'], ['works'])];
    const head = [file('b.ts', ['GET /a']), file('c.ts', ['POST /c'], ['works', 'works'])];
    const { added, removed } = diffBehavior(base, head);
    expect(added.map((item) => `${item.kind} ${item.name} ${item.path}:${item.line}`)).toEqual([
      'route POST /c c.ts:1',
      'test works c.ts:11',
    ]);
    expect(removed.map((item) => item.name)).toEqual(['GET /b']);
  });

  it('leaves out unmeasured files on both sides', () => {
    const changes = diffBehavior([file('a.ts', ['GET /a'])], [], new Set(['a.ts']));
    expect(changes).toEqual({ added: [], removed: [] });
  });
});

describe('withClaims', () => {
  it('adds the features promoted to invariant as claims', () => {
    const features = {
      changes: [
        { id: 'login', kind: 'status', from: 'goal', to: 'invariant' },
        { id: 'export', kind: 'added', to: 'goal' },
      ],
    } as FeatureOutcome;
    const gains = withClaims({ status: 'measured', added: [], removed: [] }, features);
    expect(gains.added).toEqual([
      { kind: 'claim', name: 'login', path: '.tolva/features/login.md', line: 1 },
    ]);
  });
});

describe('gain counts', () => {
  const measured = {
    status: 'measured' as const,
    ...diffBehavior([file('a.ts', ['GET /old'])], [file('a.ts', ['GET /new', 'PUT /new'], ['t'])]),
  };

  it('counts per kind that moved and sums the units added', () => {
    expect(gainCounts(measured)).toEqual([
      { kind: 'route', added: 2, removed: 1 },
      { kind: 'test', added: 1, removed: 0 },
    ]);
    expect(gainSummary(gainCounts(measured))).toBe('routes +2 −1, behavior tests +1');
    expect(gainUnits(measured)).toBe(3);
    expect(gainUnits({ ...measured, status: 'skipped' })).toBe(0);
  });
});

describe('gainsFindings', () => {
  const route = { kind: 'route' as const, name: 'GET /a', path: 'a.ts', line: 3 };
  const test = { kind: 'test' as const, name: 't', path: 'a.test.ts', line: 1 };

  it.each([
    ['entry points without a test', [route], 1],
    ['entry points with a test', [route, test], 0],
    ['only tests', [test], 0],
  ])('raises untested capability for %s', (_, added, count) => {
    const findings = gainsFindings({ status: 'measured', added, removed: [] });
    expect(findings).toHaveLength(count);
  });

  it('lists the first three and counts the rest, at a stable fingerprint', () => {
    const routes = [1, 2, 3, 4].map((line) => ({ ...route, name: `GET /${line}`, line }));
    const [finding] = gainsFindings({ status: 'measured', added: routes, removed: [] });
    expect(finding?.message).toContain('route `GET /3` (`a.ts:3`) and 1 more');
    expect(finding?.evidence).toEqual({ path: 'a.ts', line: 1 });
    expect(finding?.fingerprint).toBe(
      gainsFindings({ status: 'measured', added: [route], removed: [] })[0]?.fingerprint,
    );
  });
});
