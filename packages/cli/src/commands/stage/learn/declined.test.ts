import { describe, expect, it } from 'vitest';
import type { Declined } from '../improve/declined.ts';
import { lessonsFromDeclines } from './declined.ts';

const declined = (payload: Partial<Declined>): Declined => ({
  rule: 'unused/file',
  fingerprints: ['f1', 'f2'],
  outcome: 'declined',
  reason: 'the agent declined: test fixtures read by walking the folder',
  ...payload,
});

describe('lessonsFromDeclines', () => {
  it.each([
    [
      'every fingerprint of a declined candidate, with the agent’s reason',
      [declined({})],
      [],
      ['f1', 'f2'],
    ],
    [
      'only the fingerprints the agent asked to suppress',
      [declined({ suppress: [{ fingerprint: 'f2', reason: 'a fixture' }] })],
      [],
      ['f2'],
    ],
    ['nothing from a blocked agent', [declined({ outcome: 'blocked' })], [], []],
    [
      'each fingerprint once',
      [declined({}), declined({ fingerprints: ['f2', 'f3'] })],
      [],
      ['f1', 'f2', 'f3'],
    ],
    ['nothing already ignored', [declined({})], [{ fingerprint: 'f1' }, { rule: 'x/y' }], ['f2']],
  ])('proposes %s', (_name, events, ignore, fingerprints) => {
    const lessons = lessonsFromDeclines(events, ignore);
    expect(lessons.map((entry) => entry.fingerprint)).toEqual(fingerprints);
    expect(lessons.every((entry) => entry.rule === 'unused/file')).toBe(true);
  });

  it('keeps the reason on one short line', () => {
    const [suppressed] = lessonsFromDeclines(
      [declined({ suppress: [{ fingerprint: 'f1', reason: 'a\nfixture' }] })],
      [],
    );
    expect(suppressed?.reason).toBe('the agent declined: a fixture');
    const [long] = lessonsFromDeclines([declined({ reason: 'x'.repeat(300) })], []);
    expect(long?.reason).toHaveLength(200);
  });
});
