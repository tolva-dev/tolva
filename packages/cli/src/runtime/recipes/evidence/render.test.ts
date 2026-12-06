import { describe, expect, it } from 'vitest';
import { fakeSite } from '../../forge/forge.fixtures.ts';
import { bugfix, perf, single } from './evidence.fixtures.ts';
import { evidenceBlock, evidenceLines, showsEvidence } from './render.ts';

describe('showsEvidence', () => {
  it.each([
    ['a gate with evidence', bugfix, true],
    ['a single edit', single, false],
    ['attempts alone', { ...single, attempts: bugfix.attempts }, true],
  ])('%s: %s', (_name, result, shown) => {
    expect(showsEvidence(result)).toBe(shown);
  });
});

describe('evidenceLines', () => {
  it('shows the benchmarks before and after, with their samples, and the climb', () => {
    expect(evidenceLines(perf).slice(5)).toEqual([
      '| `bench` | ✅ passed | bench: a 100 → 80 ms (-20%) |',
      '',
      '| Benchmark | Base | Head | Change | Outcome |',
      '| --- | --- | --- | --- | --- |',
      '| `a` | 100 ms ±1 (n=10) | 80 ms ±1.5 (n=10) | -20% | ✅ faster |',
      '',
      '- `climb` climb of 3 rounds, kept attempt 1: 0 claude ✅ · 1 claude ✅ · 2 claude ❌, no gain',
      '- Run log: `tolva operate:log --subject repository --kind attempt/result`',
    ]);
  });

  it('lists each step with its gate and evidence, the attempts, and the run log command', () => {
    expect(evidenceLines(bugfix)).toEqual([
      'The `bugfix` recipe for `bug-fix`: every gate is code, and its tests ran `pnpm test`.',
      '',
      '| Step | Gate | Evidence |',
      '| --- | --- | --- |',
      '| `reproduce` · claude | ✅ passed | failing-test: the tests (`src/a.test.ts`) |',
      '| `fix` · codex · attempt 1 | ✅ passed | — |',
      '| `red-green` | ✅ passed | red-green: red, then green (`src/a.test.ts`) |',
      '',
      '- `fix` best of 2, kept attempt 1: 0 claude ✅, 2 new signals, 40 lines · 1 codex ✅, 0 new signals, 12 lines; 1 skipped: over budget',
      '- Run log: `tolva operate:log --subject issue/21 --kind attempt/result`',
    ]);
  });

  it('links paths into the commit and says when no test command is configured', () => {
    const lines = evidenceLines({ ...bugfix, test: undefined }, { forge: fakeSite, head: 'c0' });
    expect(lines[0]).toContain('no test command is configured (`revise.test`)');
    expect(lines.join('\n')).toContain('[`src/a.test.ts`](');
  });

  it('says when an attempt’s signals could not be measured', () => {
    const unmeasured = { index: 0, agent: 'claude', status: 'passed' as const, diffLines: 7 };
    const attempts = bugfix.attempts.map((each) => ({ ...each, attempts: [unmeasured] }));
    expect(evidenceLines({ ...bugfix, attempts }).join('\n')).toContain(
      '0 claude ✅, signals not measured, 7 lines',
    );
  });

  it('shows a failed attempt with why, and nothing for a single edit', () => {
    const failed = { index: 2, agent: 'claude', status: 'failed' as const, detail: 'tests fail' };
    const attempts = bugfix.attempts.map((each) => ({ ...each, attempts: [failed] }));
    const result = { ...bugfix, attempts };
    expect(evidenceLines(result).join('\n')).toContain('2 claude ❌, tests fail');
    expect(evidenceBlock(single)).toBe('');
    expect(evidenceBlock(undefined)).toBe('');
  });

  it.each([
    ['best-of', 'best of 1'],
    ['retry', '1 tries'],
    ['panel', 'panel of 1'],
  ] as const)('names the %s strategy by its attempt count', (strategy, named) => {
    const attempt = { index: 0, agent: 'claude', status: 'passed' as const };
    const attempts = [{ step: 'fix', strategy, attempts: [attempt] }];
    expect(evidenceLines({ ...bugfix, attempts })).toContain(`- \`fix\` ${named}: 0 claude ✅`);
  });
});
