import { describe, expect, it } from 'vitest';
import { bindOverrides, overrideCandidates, parseOverride } from './overrides.ts';

const pushed = '2026-11-30T10:00:00Z';
const comment = (body: string, createdAt = '2026-11-30T11:00:00Z', author = 'owner') => ({
  author,
  body,
  createdAt,
});

describe('parseOverride', () => {
  it.each([
    ['/tolva accept', { action: 'accept' }],
    ['/tolva accept  abc123 because', { action: 'accept', fingerprint: 'abc123' }],
    ['Looks fine.\n/tolva accept abc123\nthanks', { action: 'accept', fingerprint: 'abc123' }],
    ['/tolva reject breaks the public API', { action: 'reject', reason: 'breaks the public API' }],
    ['/tolva reject', { action: 'reject' }],
    ['  /tolva reject  too wide ', { action: 'reject', reason: 'too wide' }],
  ])('parses %j', (body, expected) => {
    expect(parseOverride(body)).toEqual(expected);
  });

  it.each([
    'please /tolva accept',
    '> /tolva accept',
    '/tolva accepted',
    '/tolva approve',
    '/tolvaaccept',
    '<!-- tolva:verify -->\nRun `/tolva accept` to accept.\n/tolva accept',
  ])('ignores %j', (body) => {
    expect(parseOverride(body)).toBeUndefined();
  });
});

describe('overrideCandidates', () => {
  it('keeps commands written after the head was pushed', () => {
    const comments = [
      comment('/tolva accept', '2026-11-30T09:00:00Z'),
      comment('/tolva accept', pushed),
      comment('just a note'),
      comment('/tolva reject no'),
    ];
    expect(overrideCandidates(comments, pushed)).toEqual([
      { ...comments[3], command: { action: 'reject', reason: 'no' } },
    ]);
  });

  it('keeps nothing when the push time is unknown', () => {
    expect(overrideCandidates([comment('/tolva accept')], undefined)).toEqual([]);
    expect(overrideCandidates([comment('/tolva accept')], 'not a date')).toEqual([]);
  });
});

describe('bindOverrides', () => {
  it('binds the commands of people with write access to the head', () => {
    const candidates = overrideCandidates(
      [comment('/tolva accept fp1'), comment('/tolva accept', undefined, 'drive-by')],
      pushed,
    );
    expect(bindOverrides(candidates, 'h1', new Set(['owner']))).toEqual([
      {
        head: 'h1',
        action: 'accept',
        fingerprint: 'fp1',
        by: 'owner',
        at: '2026-11-30T11:00:00Z',
      },
    ]);
  });
});
