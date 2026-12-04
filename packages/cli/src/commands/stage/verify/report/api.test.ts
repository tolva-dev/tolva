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

const at = (name: string, line: number) => ({ path: 'src/a.ts', name, line });
const changes: ApiOutcome['changes'] = [
  { kind: 'added', ...at('g', 9), detail: 'added', public: true },
  { kind: 'removed', ...at('helper', 5), detail: 'removed', public: false },
  { kind: 'signature', ...at('f', 3), detail: 'requires 2 parameters, was 1', public: true },
];

describe('the API section', () => {
  it('lists public breaking changes, then internal ones, asks for a decision, and shows the value', () => {
    const { outcome, report } = reportWith({ status: 'measured', changes });
    expect(outcome.verdict).toBe('needs-decision');
    expect(report).toContain('API</b> · 1 breaking change, 1 internal change, 1 addition');
    expect(report).toMatch(
      /breaking: signature \| `src\/a.ts:3` `f` \| requires 2 parameters, was 1 \|\n\| breaking: removed \(internal\) \| `src\/a.ts:5` `helper` \| removed \|\n\| added \| `src\/a.ts:9` `g`/,
    );
    expect(report).toContain('| `api/breaking-changes` | 1 changes | — | no limit |');
  });

  it('only informs when every breaking change is internal', () => {
    const internal = changes.filter((change) => !change.public);
    expect(reportWith({ status: 'measured', changes: internal }).outcome.verdict).toBe('pass');
  });

  it('blocks a release candidate whose version does not bump major', () => {
    const minor = reportWith(
      { status: 'measured', changes },
      { version: '1.5.0', since: 'v1.4.0' },
    );
    expect(minor.outcome.verdict).toBe('fail');
    expect(minor.report).toContain('1 addition since the last release');
    const major = reportWith(
      { status: 'measured', changes },
      { version: '2.0.0', since: 'v1.4.0' },
    );
    expect(major.outcome.verdict).toBe('needs-decision');
  });

  it('says which files were not measured and so not judged', () => {
    const api: ApiOutcome = { status: 'measured', changes: [], unmeasured: ['src/b.ts'] };
    const { report } = reportWith(api);
    expect(report).toContain('API</b> · no change (1 file not measured)');
    expect(report).toContain(
      'Not measured, so not compared or judged: the engine could not read or parse 1 file at the base or the head: `src/b.ts`.',
    );
  });

  it('says why the API was not compared', () => {
    const { report } = reportWith({ status: 'skipped', changes: [], reason: 'no engine' });
    expect(report).toContain('Skipped: no engine');
  });
});
