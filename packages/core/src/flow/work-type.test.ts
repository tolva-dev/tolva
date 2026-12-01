import { describe, expect, it } from 'vitest';
import type { WorkProfile, WorkType } from '../contracts/plugin.ts';
import { fileKind, matchRules } from './work-type.ts';

const work: WorkProfile = { origin: 'build', labels: ['bug'], files: [] };
const labeled = (label: string) => (facts: WorkProfile) => facts.labels.includes(label);
const types: WorkType[] = [
  { id: 'bug-fix', summary: '', rules: [{ id: 'bug', summary: '', matches: labeled('bug') }] },
  {
    id: 'refactor',
    summary: '',
    rules: [{ id: 'refactor', summary: '', matches: labeled('refactor') }],
  },
  {
    id: 'urgent',
    summary: '',
    rules: [{ id: 'urgent', summary: '', priority: 5, matches: labeled('urgent') }],
  },
  {
    id: 'broken',
    summary: '',
    rules: [
      {
        id: 'throws',
        summary: '',
        matches: () => {
          throw new Error('broken rule');
        },
      },
    ],
  },
];

describe('matchRules', () => {
  it.each([
    [['bug'], { kind: 'matched', workType: 'bug-fix', rule: 'bug' }],
    [[], { kind: 'none' }],
    [['bug', 'refactor'], { kind: 'ambiguous', workTypes: ['bug-fix', 'refactor'] }],
    [['bug', 'refactor', 'urgent'], { kind: 'matched', workType: 'urgent', rule: 'urgent' }],
  ])('classifies labels %j', (labels, expected) => {
    expect(matchRules(types, { ...work, labels })).toEqual(expected);
  });
});

describe('fileKind', () => {
  const isTest = (path: string) => path.endsWith('.test.ts');
  it.each([
    ['src/a.test.ts', 'test'],
    ['docs/guide/setup.html', 'docs'],
    ['README.md', 'docs'],
    ['src/a.ts', 'code'],
  ])('%s is %s', (path, kind) => {
    expect(fileKind(path, isTest)).toBe(kind);
  });
});
