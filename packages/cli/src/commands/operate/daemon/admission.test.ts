import { workItem, writeEvent, type EventDraft, type RunEvent, type WorkKind } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryReader } from '../../../runtime/history/events.ts';
import { admission, type AdmissionSources, type RepoAdmission } from './admission.ts';
import { createAdmit } from './admit.ts';

const now = new Date('2026-11-30T12:00:00.000Z');

function item(kind: WorkKind, cost?: { agentCalls?: number; usd?: number }) {
  const subject =
    kind === 'decision' ? { kind: 'repository' as const } : { kind: 'pull' as const, number: 1 };
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts: {},
    ...(cost && { cost }),
    source: { trigger: 'sweep' },
  });
}

function stamped(draft: EventDraft): RunEvent {
  return { ...draft, id: 'i', run: 'OLD', at: '2026-11-30T09:00:00.000Z', v: 1 } as RunEvent;
}

const report = stamped({
  repo: 'o/r',
  subject: { kind: 'pull', number: 1 },
  version: 'h',
  kind: 'agent/report',
  payload: {
    stage: 'review',
    agent: 'claude',
    outcome: 'ran',
    usage: { calls: 2, inputTokens: 1, outputTokens: 1, costUsd: 1 },
  },
});

const decisionIssue = stamped(
  writeEvent('o/r', {
    write: {
      kind: 'issue-create',
      subject: { kind: 'repository' },
      payload: { fingerprint: 'f', title: 't', body: 'b', labels: [], role: 'decision' },
      expected: {},
      as: 'tolva',
      source: { command: 'repo:decisions' },
    },
    outcome: 'applied',
  }),
);

function sources(events: RunEvent[], owner: Partial<AdmissionSources> = {}): AdmissionSources {
  return { read: memoryReader(events), now: () => now, ...owner };
}

describe('admission', () => {
  it.each<[string, WorkKind, Partial<AdmissionSources>, RepoAdmission, string | undefined]>([
    ['an agent item without budgets', 'review', {}, {}, undefined],
    [
      'an agent item within the owner budget',
      'review',
      { budget: { daily: { calls: 3 } } },
      {},
      undefined,
    ],
    [
      'an agent item over a budget the repository lowered',
      'review',
      { budget: { daily: { calls: 3 } } },
      { budget: { daily: { calls: 2 } } },
      'daily budget of 2 calls for the repository spent',
    ],
    [
      'a forge-only item whatever the budget',
      'merge',
      { budget: { daily: { calls: 0 } } },
      {},
      undefined,
    ],
    [
      'a decision after today’s decision issue',
      'decision',
      {},
      {},
      'decision-issue limit of 1 per repository per day reached',
    ],
    [
      'a decision when the owner allows two a day',
      'decision',
      { writes: { 'decision-issue': 2 } },
      {},
      undefined,
    ],
    [
      'a merge of a held repository',
      'merge',
      {},
      { held: 'held by #9 (tolva:hold)' },
      'held by #9 (tolva:hold)',
    ],
    ['a review of a held repository', 'review', {}, { held: 'held by #9 (tolva:hold)' }, undefined],
    [
      'an agent item once the machine budget is spent',
      'review',
      { machine: { calls: 2 } },
      {},
      'daily budget of 2 calls for the machine spent',
    ],
    [
      "an agent item once the machine's monthly budget is spent",
      'review',
      { machine: { calls: 50, monthly: { costUsd: 1 } } },
      {},
      'monthly budget of $1 for the machine spent',
    ],
    [
      "an agent item once the repository's monthly budget is spent",
      'review',
      { budget: { monthly: { calls: 10 } } },
      { budget: { monthly: { calls: 2 } } },
      'monthly budget of 2 calls for the repository spent',
    ],
    [
      'a forge-only item whatever the monthly budget',
      'merge',
      { budget: { monthly: { costUsd: 0 } } },
      {},
      undefined,
    ],
    [
      'a forge-only item whatever the machine budget',
      'merge',
      { machine: { calls: 0 } },
      {},
      undefined,
    ],
  ])('%s', (_, kind, owner, repo, reason) => {
    expect(admission(item(kind), repo, sources([report, decisionIssue], owner))).toBe(reason);
  });

  it.each<[string, { agentCalls?: number; usd?: number } | undefined, string | undefined]>([
    ['admits an item while nothing estimates it', undefined, undefined],
    ['admits an item whose estimate fits', { agentCalls: 1, usd: 0.5 }, undefined],
    [
      'holds back an item whose estimate does not fit',
      { agentCalls: 2, usd: 0.5 },
      'estimated 2 calls exceed what is left of the daily budget for the repository',
    ],
    [
      'holds back by the machine budget first',
      { usd: 3 },
      'estimated $3 exceeds what is left of the daily budget for the machine',
    ],
  ])('%s', (_, cost, reason) => {
    const owner = { budget: { daily: { calls: 3 } }, machine: { costUsd: 3 } };
    expect(admission(item('review', cost), {}, sources([report], owner))).toBe(reason);
  });

  it("counts the month's earlier days in the monthly budget, not in the daily one", () => {
    const earlier = { ...report, at: '2026-11-02T09:00:00.000Z' };
    const owner = { budget: { daily: { calls: 3 }, monthly: { calls: 3 } } };
    expect(admission(item('review', { agentCalls: 1 }), {}, sources([earlier], owner))).toBe(
      undefined,
    );
    expect(
      admission(item('review', { agentCalls: 1 }), {}, sources([earlier, report], owner)),
    ).toBe('monthly budget of 3 calls for the repository spent');
  });
});

describe('createAdmit', () => {
  it('records a limited item when its reason changes, not on every pass', () => {
    const recorded: EventDraft[] = [];
    const logged: Record<string, unknown>[] = [];
    let budget = { daily: { calls: 1 } };
    const admit = createAdmit(
      {
        read: memoryReader([report]),
        now: () => now,
        get budget() {
          return budget;
        },
      },
      { record: (draft) => recorded.push(draft), log: (event) => logged.push(event) },
    );
    const review = item('review');
    expect(admit(review, {})).toBe('daily budget of 1 calls for the repository spent');
    expect(admit(review, {})).toBeDefined();
    budget = { daily: { calls: 5 } };
    expect(admit(review, {})).toBeUndefined();
    budget = { daily: { calls: 1 } };
    admit(review, {});
    expect(recorded).toHaveLength(2);
    expect(recorded[0]).toMatchObject({
      repo: 'o/r',
      subject: { kind: 'pull', number: 1 },
      version: 'h',
      kind: 'work/limited',
      payload: { kind: 'review', reason: 'daily budget of 1 calls for the repository spent' },
    });
    expect(logged[0]).toMatchObject({ event: 'limited', kind: 'review' });
  });

  const buildReport = (stage: string) =>
    ({ ...report, payload: { ...report.payload, stage } }) as RunEvent;

  it.each<[string, WorkKind, string, string | undefined]>([
    [
      'holds back a Build round once the build budget its reports count is spent',
      'build-round',
      'build',
      'daily budget of 2 calls for build spent',
    ],
    ['admits a Build round while only other work spent', 'build-round', 'review', undefined],
    [
      'holds back an implementation once its budget is spent',
      'build-implement',
      'build-implement',
      'daily budget of 2 calls for build-implement spent',
    ],
  ])('%s', (_, kind, stage, reason) => {
    const kinds = { build: { calls: 2 }, 'build-implement': { calls: 2 } };
    const owner = { budget: { daily: { kinds } } };
    expect(admission(item(kind), {}, sources([buildReport(stage)], owner))).toBe(reason);
  });
});
