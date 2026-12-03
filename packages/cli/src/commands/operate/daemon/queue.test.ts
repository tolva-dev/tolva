import { workItem, type WorkItem } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { runQueue } from './queue.ts';
import type { Running } from './running.ts';

const limits = { agents: 2, perRunner: 1, worktrees: 1 };

function item(number: number, kind: WorkItem['kind'] = 'improve'): WorkItem {
  const subject = { kind: 'pull' as const, number };
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts: {},
    source: { trigger: 'sweep' },
  });
}

/** A clock that only moves when the queue sleeps, by exactly the time it sleeps. */
function fakeClock() {
  let now = 0;
  return { now: () => now, sleep: async (ms: number) => void (now += ms) };
}

describe('runQueue deadlines', () => {
  it('reports an item past its deadline, stops waiting for it, and runs the next', async () => {
    const clock = fakeClock();
    const stuck: Running[] = [];
    const ran: number[] = [];
    const run = (each: WorkItem) => {
      if (each.subject.kind === 'pull') ran.push(each.subject.number);
      return each.subject.kind === 'pull' && each.subject.number === 1
        ? new Promise<void>(() => undefined)
        : Promise.resolve();
    };
    await runQueue([item(1), item(2)], {
      limits,
      claims: () => ['worktree'],
      run,
      stopping: () => false,
      watch: { ...clock, deadline: () => 60_000, stuck: (each) => stuck.push(each) },
    });
    expect(ran).toEqual([1, 2]);
    expect(stuck.map((each) => [each.item.subject, each.startedAt, each.deadlineAt])).toEqual([
      [{ kind: 'pull', number: 1 }, 0, 60_000],
    ]);
  });

  it('starts nothing once stopping, and drains only up to the deadline', async () => {
    const clock = fakeClock();
    const stuck: Running[] = [];
    let stopping = false;
    let started = 0;
    await runQueue([item(1), item(2)], {
      limits: { ...limits, worktrees: 2 },
      claims: () => ['worktree'],
      run: () => {
        started += 1;
        stopping = true;
        return new Promise<void>(() => undefined);
      },
      stopping: () => stopping,
      watch: { ...clock, deadline: () => 1000, stuck: (each) => stuck.push(each) },
    });
    expect(started).toBe(1);
    expect(stuck).toHaveLength(1);
    expect(clock.now()).toBe(1000);
  });

  it('tells the watch what starts, finishes, and waits', async () => {
    const events: string[] = [];
    await runQueue([item(1), item(2, 'merge')], {
      limits,
      claims: (each) => (each.kind === 'merge' ? [] : ['worktree']),
      run: async () => undefined,
      stopping: () => false,
      watch: {
        started: (each) => events.push(`start ${each.kind}`),
        finished: (each) => events.push(`end ${each.kind}`),
        pending: (items) => events.push(`pending ${items.length}`),
      },
    });
    expect(events).toEqual([
      'pending 2',
      'start improve',
      'pending 1',
      'start merge',
      'pending 0',
      'end improve',
      'end merge',
    ]);
  });
});
