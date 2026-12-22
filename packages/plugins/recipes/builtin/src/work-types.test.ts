import type { WorkProfile } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { workTypes } from './work-types.ts';

const matching = (work: WorkProfile) =>
  workTypes
    .filter((type) => (type.rules ?? []).some((rule) => rule.matches(work)))
    .map((type) => type.id);

const build = (labels: string[]): WorkProfile => ({ origin: 'build', labels, files: [] });

describe('built-in classification rules', () => {
  it.each<[string, WorkProfile, string[]]>([
    ['an unlabeled planned issue', build([]), []],
    ['a bug label', build(['bug']), ['bug-fix']],
    ['a typed bug label', build(['type: bug']), ['bug-fix']],
    ['a triaged bug report', build(['tolva:triage:bug']), ['bug-fix']],
    ['a debug label', build(['debugging']), []],
    ['a refactor label', build(['kind/refactor']), ['refactor']],
    [
      'Improve on a rule',
      { origin: 'improve', rule: 'unused', labels: [], files: [] },
      ['signal-fix'],
    ],
    [
      'Improve on a bench rule',
      { origin: 'improve', rule: 'bench/regression', labels: [], files: [] },
      ['signal-fix', 'perf-improve'],
    ],
    [
      'Improve on a bench rule named by its branch slug',
      { origin: 'improve', rule: 'bench-slow', labels: [], files: [] },
      ['signal-fix', 'perf-improve'],
    ],
    [
      'Improve on a rule that only starts like bench',
      { origin: 'improve', rule: 'benchmarks', labels: [], files: [] },
      ['signal-fix'],
    ],
    [
      'a dependency update, labeled or not',
      {
        origin: 'dependency',
        dependency: { name: 'vite', jump: 'major' },
        labels: ['bug'],
        files: [],
      },
      ['bug-fix', 'dependency-update'],
    ],
  ])('%s', (_name, work, expected) => {
    expect(matching(work)).toEqual(expected);
  });
});
