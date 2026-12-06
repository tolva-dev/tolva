import type { WorkItem } from '@tolva/core';

/**
 * Pull request items the daemon ran to an answer, with the head and default branch they saw. A
 * sweep leaves such an item while neither moved: the watch's triggers (a new head, finished
 * checks, a comment, a merge) run it when something changes, so rerunning it on every sweep only
 * spends forge calls. It still runs once its answer is `maxAgeMs` old, the sweep's fallback.
 */
export interface Settled {
  /** Whether a sweep can leave the item, given the default branch head the clone is at. */
  holds(item: WorkItem, base: string | undefined): boolean;
  /** Keeps what a run ended with: settled on an answer (`ok` or `negative`), forgotten otherwise. */
  keep(item: WorkItem, base: string | undefined, code: number): void;
}

interface Answer {
  head: string;
  base: string;
  at: number;
}

const answered = new Set([0, 1]);
const defaultMaxAgeMs = 3_600_000;

export function settledItems(maxAgeMs = defaultMaxAgeMs, now: () => number = Date.now): Settled {
  const answers = new Map<string, Answer>();
  return {
    holds: (item, base) => {
      const answer = answers.get(keyOf(item));
      if (!answer || base === undefined || item.facts.waiting === 'person') return false;
      return answer.head === item.version && answer.base === base && now() - answer.at < maxAgeMs;
    },
    keep: (item, base, code) => {
      if (item.subject.kind !== 'pull') return;
      const key = keyOf(item);
      if (base === undefined || !answered.has(code)) return void answers.delete(key);
      answers.set(key, { head: item.version, base, at: now() });
    },
  };
}

function keyOf(item: WorkItem): string {
  const number = item.subject.kind === 'pull' ? item.subject.number : 0;
  return `${item.repo} ${item.kind} ${number}`;
}
