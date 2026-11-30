import { decisionMarker, type DecisionMark } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { deadlineOf, decisionDeadline } from './deadline.ts';

const since = '2026-11-01T00:00:00.000Z';
const body = (mark: DecisionMark) => `Question\n\n${decisionMarker(mark)}`;

describe('deadlineOf', () => {
  it.each<[string, string, string | undefined]>([
    [
      'a defaulting topic',
      body({ since, asked: since, topic: 'suppression' }),
      '2026-11-15T00:00:00.000Z',
    ],
    ['a topic that waits', body({ since, asked: since, topic: 'breach' }), undefined],
    ['an issue asked before topics were recorded', body({ since, asked: since }), undefined],
    [
      'a resolved decision',
      body({ since, asked: since, topic: 'suppression', resolved: 'accept' }),
      undefined,
    ],
    ['an unknown topic', body({ since, asked: since, topic: 'nope' }), undefined],
    ['no marker', 'Question', undefined],
  ])('reads %s', (_name, text, deadline) => {
    expect(deadlineOf(text)).toBe(deadline);
  });

  it('reads the default of a topic a plugin registered', () => {
    const release = {
      id: 'acme:release',
      options: [{ verb: 'ship' }, { verb: 'hold' }],
      answeredBy: 'writers' as const,
      default: { verb: 'ship', afterDays: 2 },
    };
    const text = body({ since, asked: since, topic: release.id });
    expect(deadlineOf(text)).toBeUndefined();
    expect(deadlineOf(text, [release])).toBe('2026-11-03T00:00:00.000Z');
  });

  it('takes the earliest of the open decision issues', async () => {
    const later = body({ since: '2026-11-10T00:00:00.000Z', asked: since, topic: 'suppression' });
    const issue = (number: number, text: string) => ({
      number,
      url: 'u',
      title: 't',
      body: text,
      labels: [],
      state: 'open' as const,
    });
    const forge = fakeForge({
      openIssues: vi.fn(async () => [
        issue(1, later),
        issue(2, body({ since, asked: since, topic: 'suppression' })),
      ]),
    });
    expect(await decisionDeadline(forge)).toBe('2026-11-15T00:00:00.000Z');
    expect(forge.openIssues).toHaveBeenCalledWith('tolva:decision');
  });
});
