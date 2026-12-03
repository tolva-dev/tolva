import type { WorkProfile } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { PullChange } from '../selection-change.ts';
import { pullProfile } from './profile.ts';

const pull = { title: 'Fix crash', body: 'It crashes.', labels: ['bug'] };
const files = [{ path: 'src/a.ts' }, { path: 'src/a.test.ts' }, { path: 'docs/a.md' }];
const isTest = (path: string) => path.endsWith('.test.ts');
const kinds = [
  { path: 'src/a.ts', kind: 'code' },
  { path: 'src/a.test.ts', kind: 'test' },
  { path: 'docs/a.md', kind: 'docs' },
];

describe('pullProfile', () => {
  it.each<[string, PullChange, Partial<WorkProfile>]>([
    [
      'a person’s, with its text',
      { origin: 'human' },
      { origin: 'human', text: { title: pull.title, body: pull.body } },
    ],
    ['Build’s, without text', { origin: 'build' }, { origin: 'build' }],
    [
      'Improve’s, with its rule',
      { origin: 'improve', improveRule: 'unused-file' },
      { origin: 'improve', rule: 'unused-file' },
    ],
    [
      'a dependency update, with its jump',
      { origin: 'dependency', dependencyJump: 'major', dependency: 'vite' },
      { origin: 'dependency', dependency: { name: 'vite', jump: 'major' } },
    ],
    [
      'an unread dependency update as other',
      { origin: 'dependency', dependencyJump: 'unknown' },
      { origin: 'dependency', dependency: { name: '', jump: 'other' } },
    ],
  ])('profiles %s', (_, change, expected) => {
    expect(pullProfile(pull, change, files, isTest)).toEqual({
      labels: ['bug'],
      files: kinds,
      ...expected,
    });
  });
});
