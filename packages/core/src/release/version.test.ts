import { describe, expect, it } from 'vitest';
import {
  bumpOf,
  bumpsBreaking,
  conventional,
  isVersion,
  nextVersion,
  plannedVersion,
} from './version.ts';

const none = { messages: [], breaking: [], dependencyMajors: [] };

describe('bumpOf', () => {
  it.each([
    [{ ...none, messages: ['fix: a', 'chore: b'] }, 'patch', []],
    [{ ...none, messages: ['feat(cli): a', 'fix: b'] }, 'minor', ['1 feat commit(s)']],
    [{ ...none, dependencyMajors: ['zod'] }, 'minor', ['zod major']],
    [{ ...none, messages: ['feat!: drop node 20'] }, 'major', ['1 breaking commit(s)']],
    [{ ...none, messages: ['fix: a\n\nBREAKING CHANGE: b'] }, 'major', ['1 breaking commit(s)']],
    [{ ...none, messages: ['feat: a'], breaking: [7] }, 'major', ['breaking finding on #7']],
  ] as const)('%j is a %s release', (inputs, bump, reasons) => {
    expect(bumpOf(inputs)).toEqual({ bump, reasons });
  });
});

describe('conventional', () => {
  it.each([
    ['feat(x): y', { type: 'feat', breaking: false }],
    ['Fix!: y', { type: 'fix', breaking: true }],
    ['Merge pull request #1', { type: undefined, breaking: false }],
  ])('reads %s', (message, expected) => {
    expect(conventional(message)).toEqual(expected);
  });
});

describe('nextVersion', () => {
  it.each([
    ['1.2.3', 'patch', '1.2.4'],
    ['v1.2.3', 'minor', '1.3.0'],
    ['1.2.3-rc.1', 'major', '2.0.0'],
    ['0.4.2', 'major', '0.5.0'],
    ['0.4.2', 'minor', '0.5.0'],
    ['next', 'patch', undefined],
  ] as const)('%s with a %s bump is %s', (current, bump, next) => {
    expect(nextVersion(current, bump)).toBe(next);
  });
});

describe('isVersion', () => {
  it.each([
    ['1.2.3', true],
    ['1.2.3-rc.1', true],
    ['v1.2.3', false],
    ['1.2', false],
  ])('%s is %s', (text, expected) => {
    expect(isVersion(text)).toBe(expected);
  });
});

describe('plannedVersion', () => {
  const minor = { bump: 'minor' as const, reasons: ['1 feat commit(s)'] };
  it.each([
    [
      { released: '1.2.3', bump: minor },
      { version: '1.3.0', ...minor },
    ],
    [
      { released: '1.2.3', override: '2.0.0', bump: minor },
      { version: '2.0.0', bump: 'minor', reasons: ['set by the owner'] },
    ],
    [
      { declared: '1.0.0', bump: minor },
      { version: '1.0.0', bump: 'minor', reasons: ['first release'] },
    ],
    [
      { declared: 'next', bump: minor },
      { version: '0.1.0', bump: 'minor', reasons: ['first release'] },
    ],
    [{ released: 'nightly', bump: minor }, undefined],
  ])('plans %j as %j', (inputs, plan) => {
    expect(plannedVersion(inputs)).toEqual(plan);
  });
});

describe('bumpsBreaking', () => {
  it.each([
    ['2.0.0', 'v1.4.2', true],
    ['1.5.0', 'v1.4.2', false],
    ['0.5.0', 'v0.4.2', true],
    ['0.4.3', 'v0.4.2', false],
    ['1.0.0', 'release-0.9.0', true],
    ['1.0.0', undefined, true],
    ['1.5.0', 'v1.4.0-rc.1', false],
    ['1.5.0', 'v1.x', true],
    ['1.5.0', `v${'9'.repeat(5000)}`, true],
  ])('%s over %s is %s', (version, since, expected) => {
    expect(bumpsBreaking(version, since)).toBe(expected);
  });
});
