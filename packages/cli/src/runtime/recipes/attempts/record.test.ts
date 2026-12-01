import type { EventDraft } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { attemptStamped } from './record.ts';

const where = { repo: 'o/r', subject: { kind: 'repository' as const }, version: 'h' };

describe('attemptStamped', () => {
  it('stamps agent calls with the attempt and leaves other events as they are', () => {
    const report = {
      ...where,
      kind: 'agent/report',
      payload: { stage: 's', agent: 'a', outcome: 'ran' },
    } as EventDraft;
    const limited = {
      ...where,
      kind: 'work/limited',
      payload: { kind: 'k', reason: 'r' },
    } as EventDraft;
    expect(attemptStamped(report, 2).payload).toMatchObject({ attempt: 2 });
    expect(attemptStamped(limited, 2)).toBe(limited);
  });
});
