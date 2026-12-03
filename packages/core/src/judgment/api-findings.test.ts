import { describe, expect, it } from 'vitest';
import type { ApiChange } from './api-diff.ts';
import { apiFindings, breakingCount, type ApiOutcome } from './api-findings.ts';
import { judge } from './verdicts.ts';

const context = { context: { origin: 'human', areas: [] }, head: 'h' };
const change = (kind: ApiChange['kind'], name: string, path = 'src/a.ts'): ApiChange => ({
  ...{ kind, path, name, line: 3 },
  detail: kind === 'added' ? 'added' : 'removed',
});
const measured = (...changes: ApiChange[]): ApiOutcome => ({ status: 'measured', changes });

describe('apiFindings', () => {
  it('asks for a decision on a breaking change and informs of additions, one per file', () => {
    const api = measured(change('removed', 'f'), change('added', 'g'), change('added', 'h'));
    const findings = apiFindings(api, false);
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
    expect(judge(findings, context).findings.map((each) => each.effect)).toEqual([
      'decide',
      'inform',
    ]);
  });

  it('blocks a breaking change on a release candidate', () => {
    const findings = apiFindings(measured(change('visibility', 'f')), true);
    expect(findings[0]?.severity).toBe('high');
    expect(judge(findings, context).verdict).toBe('fail');
  });

  it('keeps a fingerprint per export and change across heads', () => {
    const [first] = apiFindings(measured(change('removed', 'f')), false);
    const [again] = apiFindings(measured({ ...change('removed', 'f'), line: 9 }), true);
    expect(first?.fingerprint).toBe(again?.fingerprint);
  });

  it('has nothing and counts nothing when the API was not compared', () => {
    const skipped: ApiOutcome = { status: 'skipped', changes: [], reason: 'no engine' };
    expect(apiFindings(skipped, false)).toEqual([]);
    expect(apiFindings(undefined, false)).toEqual([]);
    expect(breakingCount(skipped)).toBeNull();
    expect(breakingCount(measured(change('removed', 'f'), change('added', 'g')))).toBe(1);
  });
});
