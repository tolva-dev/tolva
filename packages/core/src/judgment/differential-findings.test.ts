import { describe, expect, it } from 'vitest';
import { differentialFindings, type DifferentialResult } from './differential-findings.ts';
import { effectOf } from './verdicts.ts';

const withoutInput: DifferentialResult = {
  name: 'format',
  run: 'fmt {input}',
  status: 'changed',
  summary: 'stdout differs',
  diff: ['@@ line 1 @@', '- a', '+ b'],
};
const result = (overrides: Partial<DifferentialResult>): DifferentialResult => ({
  ...withoutInput,
  input: 'fixtures/a.txt',
  ...overrides,
});
const context = (origin: string) => ({ origin, areas: [] });
const findings = (results: DifferentialResult[]) =>
  differentialFindings({ status: 'ran', results, notes: [] });

describe('differentialFindings', () => {
  it('reports each changed result, naming the check, the input, and how it differs', () => {
    const [finding, ...rest] = findings([result({}), result({ status: 'same', diff: [] })]);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({
      kind: 'runtime/behavior-changed',
      subject: 'format: fixtures/a.txt',
      message:
        'Differential check `format` on `fixtures/a.txt` differs from the base (stdout differs)',
      evidence: { path: 'fixtures/a.txt' },
    });
  });

  it('points a check without inputs at the config declaring it', () => {
    const [finding] = findings([withoutInput]);
    expect(finding).toMatchObject({ subject: 'format', evidence: { path: '.tolva/config.yml' } });
  });

  it.each([
    ['improve', 'decide'],
    ['dependency', 'decide'],
    ['human', 'inform'],
    ['build', 'inform'],
  ])('defaults to %s → %s', (origin, effect) => {
    const effects = findings([result({})]).map((finding) => effectOf(finding, [], context(origin)));
    expect(effects).toEqual([effect]);
  });
});
