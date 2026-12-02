import { describe, expect, it } from 'vitest';
import { commandRun, pull, reviewReport } from './daemon.fixtures.ts';
import { historyOf, readHistory } from './history.ts';

const repository = { kind: 'repository' as const };

describe('historyOf', () => {
  it('takes the newest review risk of each pull request', () => {
    const history = historyOf([
      reviewReport(1, 't3', 'low'),
      reviewReport(1, 't1', 'high'),
      reviewReport(2, 't2', 'medium'),
    ]);
    expect([...history.risk]).toEqual([
      [2, 'medium'],
      [1, 'low'],
    ]);
  });

  it('counts the pull requests whose latest Land run is queued behind each head', () => {
    const history = historyOf([
      commandRun('stage:land', pull(5), 't3', { ahead: 3 }),
      commandRun('stage:land', pull(6), 't3', { ahead: 3 }),
      commandRun('stage:land', pull(7), 't3', {}),
      commandRun('stage:land', pull(7), 't1', { ahead: 3 }),
    ]);
    expect(history.behind.get(3)).toEqual([5, 6]);
  });

  it('knows when each command last ran on each subject, and Improve’s latest score', () => {
    const history = historyOf([
      commandRun('stage:improve', repository, 't4', { outcome: 'idle' }),
      commandRun('stage:improve', repository, 't3', { score: 2105 }),
      commandRun('stage:review', pull(1), 't2'),
      commandRun('stage:review', pull(1), 't1'),
    ]);
    expect(history.lastRun.get('stage:review pull/1')).toBe('t2');
    expect(history.lastRun.get('stage:improve repository')).toBe('t4');
    expect(history.improveScore).toBe(2105);
    expect(history.improveHotspot).toBeUndefined();
  });

  it('reads the hotspot score from the run that gave the score', () => {
    const history = historyOf([
      commandRun('stage:improve', repository, 't2', { score: 2105 }),
      commandRun('stage:improve', repository, 't1', { score: 1100, hotspot: 48 }),
    ]);
    expect(history).toMatchObject({ improveScore: 2105 });
    expect(historyOf(history.events.slice(1)).improveHotspot).toBe(48);
  });

  it('is empty without a run log', () => {
    expect(readHistory(undefined, 'o/r')).toMatchObject({ events: [], risk: new Map() });
  });
});
