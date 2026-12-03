import { workItem, type EventDraft, type WorkKind } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryReader } from '../../../runtime/history/events.ts';
import { admission, type AdmissionSources, type RepoAdmission } from './admission.ts';
import { createAdmit } from './admit.ts';

const now = new Date('2026-11-30T12:00:00.000Z');
const sources: AdmissionSources = { read: memoryReader([]), now: () => now };
const quota = (remaining: number) => ({
  key: 'github:app:tolva:7',
  limit: 5000,
  remaining,
  resetAt: '2026-11-30T12:40:00.000Z',
  observedAt: now.toISOString(),
});

function item(kind: WorkKind, facts = {}) {
  const subject = { kind: 'pull' as const, number: 1 };
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts,
    source: { trigger: 'sweep' },
  });
}

describe('quota admission', () => {
  it.each<[string, WorkKind, object, RepoAdmission, string | undefined]>([
    ['plenty left', 'improve', {}, { quota: quota(4000) }, undefined],
    ['a low tier inside the reserve', 'improve', {}, { quota: quota(300) }, 'quota'],
    ['a merge inside the reserve', 'merge', {}, { quota: quota(300) }, undefined],
    [
      'a person waiting inside the reserve',
      'revise',
      { waiting: 'person' },
      { quota: quota(300) },
      undefined,
    ],
    ['a merge once exhausted', 'merge', {}, { quota: quota(0) }, 'quota'],
    ['nothing reported yet', 'improve', {}, {}, undefined],
  ])('%s', (_, kind, facts, repo, reason) => {
    expect(admission(item(kind, facts), repo, sources)).toBe(reason);
  });

  it('keeps the reserve the owner sets', () => {
    const owner = { ...sources, quotaReserve: 0.5 };
    expect(admission(item('improve'), { quota: quota(2000) }, owner)).toBe('quota');
  });

  it('records when the quota resets with the limited item', () => {
    const recorded: EventDraft[] = [];
    const logged: Record<string, unknown>[] = [];
    const admit = createAdmit(sources, {
      record: (draft) => recorded.push(draft),
      log: (event) => logged.push(event),
    });
    expect(admit(item('improve'), { quota: quota(10) })).toBe('quota');
    expect(recorded[0]?.payload).toEqual({
      kind: 'improve',
      reason: 'quota',
      until: '2026-11-30T12:40:00.000Z',
    });
    expect(logged[0]).toMatchObject({ event: 'limited', until: '2026-11-30T12:40:00.000Z' });
  });
});
