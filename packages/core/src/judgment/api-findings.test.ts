import { describe, expect, it } from 'vitest';
import type { ApiChange } from './api-diff.ts';
import { apiFindings, breakingCount, type ApiOutcome } from './api-findings.ts';
import { judge } from './verdicts.ts';

const context = { context: { origin: 'human', areas: [] }, head: 'h' };
const change = (kind: ApiChange['kind'], name: string, internal = false): ApiChange => ({
  ...{ kind, path: 'src/a.ts', name, line: 3, public: !internal },
  detail: kind === 'added' ? 'added' : 'removed',
});
const measured = (...changes: ApiChange[]): ApiOutcome => ({ status: 'measured', changes });
const candidate = (version: string, since?: string) => ({
  version,
  ...(since && { since }),
  pack: [],
});
const effects = (api: ApiOutcome, release?: ReturnType<typeof candidate>) =>
  judge(apiFindings(api, release), context).findings.map((each) => [each.kind, each.effect]);

describe('apiFindings', () => {
  it('asks for a decision on a public breaking change and informs of public additions per file', () => {
    const api = measured(change('removed', 'f'), change('added', 'g'), change('added', 'h'));
    const findings = apiFindings(api);
    expect(
      findings.map(({ kind, severity, subject, message }) => ({
        kind,
        severity,
        subject,
        message,
      })),
    ).toEqual([
      {
        ...{ kind: 'api/breaking-change', severity: 'medium', subject: 'src/a.ts#f' },
        message: '`src/a.ts:3` `f` removed',
      },
      {
        ...{ kind: 'api/added', severity: 'low', subject: 'src/a.ts' },
        message: '`src/a.ts` exports `g`, `h`',
      },
    ]);
    expect(effects(api)).toEqual([
      ['api/breaking-change', 'decide'],
      ['api/added', 'inform'],
    ]);
  });

  it('informs of breaking changes outside the public API and leaves out internal additions', () => {
    const api = measured(change('signature', 'f', true), change('added', 'g', true));
    expect(effects(api)).toEqual([['api/internal-change', 'inform']]);
    expect(breakingCount(api)).toBe(0);
  });

  it.each([
    ['blocks a candidate whose version does not bump major', '1.5.0', 'v1.4.0', 'block'],
    ['blocks a 0.x candidate that only bumps the patch', '0.4.1', 'v0.4.0', 'block'],
    ['asks on a candidate that bumps major', '2.0.0', 'v1.4.0', 'decide'],
    ['asks on a 0.x candidate that bumps the minor', '0.5.0', 'v0.4.0', 'decide'],
    ['asks on a first release', '1.0.0', undefined, 'decide'],
  ])('%s', (_, version, since, effect) => {
    expect(effects(measured(change('visibility', 'f')), candidate(version, since))).toEqual([
      ['api/breaking-change', effect],
    ]);
  });

  it('never blocks a candidate on an internal change', () => {
    const api = measured(change('removed', 'f', true));
    expect(effects(api, candidate('1.5.0', 'v1.4.0'))).toEqual([['api/internal-change', 'inform']]);
  });

  it('keeps a fingerprint per export and change across heads', () => {
    const [first] = apiFindings(measured(change('removed', 'f')));
    const [again] = apiFindings(
      measured({ ...change('removed', 'f'), line: 9 }),
      candidate('1.5.0', 'v1.4.0'),
    );
    expect(first?.fingerprint).toBe(again?.fingerprint);
  });

  it('has nothing and counts nothing when the API was not compared', () => {
    const skipped: ApiOutcome = { status: 'skipped', changes: [], reason: 'no engine' };
    expect(apiFindings(skipped)).toEqual([]);
    expect(apiFindings(undefined)).toEqual([]);
    expect(breakingCount(skipped)).toBeNull();
    expect(breakingCount(measured(change('removed', 'f'), change('added', 'g')))).toBe(1);
  });
});
