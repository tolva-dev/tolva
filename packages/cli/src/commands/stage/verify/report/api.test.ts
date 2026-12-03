import { decideVerify, type ApiOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { verifyReport } from './index.ts';
import { head, quality, sampleInput } from './report.fixtures.ts';

function reportWith(api: ApiOutcome, release?: { version: string; since: string }) {
  const measured = quality([]);
  const change = [{ id: 'api/breaking-changes', unit: 'changes', value: 1, limit: null }];
  const outcome = decideVerify({
    ...{ quality: measured, checks: [], transition: [], api },
    ...(release && { release: { ...release, pack: [] } }),
    verdicts: { context: { origin: 'human', areas: [] }, head },
    tradeoff: { policy: {}, weights: {}, change },
  });
  return { outcome, report: verifyReport({ ...sampleInput(), outcome, quality: measured }) };
}

const changes: ApiOutcome['changes'] = [
  { kind: 'added', path: 'src/a.ts', name: 'g', line: 9, detail: 'added' },
  {
    kind: 'signature',
    path: 'src/a.ts',
    name: 'f',
    line: 3,
    detail: 'requires 2 parameters, was 1',
  },
];

describe('the API section', () => {
  it('lists breaking changes first, asks for a decision, and shows the trade-off value', () => {
    const { outcome, report } = reportWith({ status: 'measured', changes });
    expect(outcome.verdict).toBe('needs-decision');
    expect(report).toContain('API</b> · 1 breaking change, 1 addition');
    expect(report).toMatch(
      /breaking: signature \| `src\/a.ts:3` `f` \| requires 2 parameters, was 1 \|\n\| added \| `src\/a.ts:9` `g`/,
    );
    expect(report).toContain('| `api/breaking-changes` | 1 changes | — | no limit |');
  });

  it('blocks a release candidate and compares it with the last release', () => {
    const { outcome, report } = reportWith(
      { status: 'measured', changes },
      { version: '2.0.0', since: 'v1.4.0' },
    );
    expect(outcome.verdict).toBe('fail');
    expect(report).toContain('1 breaking change, 1 addition since the last release');
  });

  it('says why the API was not compared', () => {
    const { report } = reportWith({ status: 'skipped', changes: [], reason: 'no engine' });
    expect(report).toContain('Skipped: no engine');
  });
});
