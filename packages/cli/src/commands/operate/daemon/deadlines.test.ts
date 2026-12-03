import { describe, expect, it } from 'vitest';
import type { WorkKind } from '@tolva/core';
import { deadlineOf } from './deadlines.ts';

describe('deadlineOf', () => {
  it.each<[WorkKind, Partial<Record<WorkKind, number>> | undefined, number]>([
    ['review', undefined, 120],
    ['improve', undefined, 120],
    ['merge', undefined, 30],
    ['record', undefined, 30],
    ['merge', { merge: 5 }, 5],
    ['review', { merge: 5 }, 120],
  ])('%s with %j is %i minutes', (kind, owner, minutes) => {
    expect(deadlineOf(kind, owner)).toBe(minutes * 60_000);
  });
});
