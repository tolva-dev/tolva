import {
  breachTopic,
  decisionFingerprint,
  renderWrite,
  suppressionTopic,
  type DecisionComment,
  type DecisionMark,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { issueBody } from '../../../runtime/issues/issues.ts';
import type { Ask } from './asks.ts';
import { decisionDraft, decisionLabel } from './body.ts';
import { planDecisions, type DecisionInputs } from './plan.ts';

const now = '2026-11-30T12:00:00.000Z';
const yesterday = '2026-11-29T09:00:00.000Z';
const earlier = '2026-11-01T09:00:00.000Z';

describe('planDecisions', () => {
  it.each<{ name: string; inputs: Partial<DecisionInputs>; plan: string[] }>([
    { name: 'nothing', inputs: {}, plan: [] },
    { name: 'a new breach', inputs: { asks: [breach('a')] }, plan: ['breach created'] },
    {
      name: 'two new breaches on one day',
      inputs: { asks: [breach('a'), breach('b')] },
      plan: ['breach created', 'breach deferred'],
    },
    {
      name: 'a breach when another issue was opened within a day',
      inputs: { asks: [breach('a')], issues: [issue(3, breach('b'), mark(now), 'closed')] },
      plan: ['breach deferred'],
    },
    {
      name: 'a breach already asked on this value',
      inputs: { asks: [breach('a')], issues: [issue(4, breach('a'), mark(yesterday))] },
      plan: ['breach unchanged #4'],
    },
    {
      name: 'a breach whose value moved',
      inputs: { asks: [breach('a', '9')], issues: [issue(4, breach('a'), mark(yesterday))] },
      plan: ['breach updated #4'],
    },
    {
      name: 'an accept from a writer',
      inputs: { asks: [breach('a')], issues: [open4], comments: said('/tolva accept fine') },
      plan: ['breach closed #4 accept by owner'],
    },
    {
      name: 'an accept from someone without write access',
      inputs: { asks: [breach('a')], issues: [open4], comments: said('/tolva accept', 'guest') },
      plan: ['breach unchanged #4'],
    },
    {
      name: "tolva's own text quoting a command",
      inputs: {
        asks: [breach('a')],
        issues: [open4],
        comments: said('/tolva accept\n<!-- tolva:own -->'),
      },
      plan: ['breach unchanged #4'],
    },
    {
      name: 'a hold',
      inputs: { asks: [breach('a')], issues: [open4], comments: said('/tolva hold') },
      plan: ['breach held #4 hold by owner'],
    },
    {
      name: 'an issue already held',
      inputs: { asks: [breach('a')], issues: [issue(4, breach('a'), resolved('hold'))] },
      plan: ['- unchanged #4'],
    },
    {
      name: 'a breach that is gone',
      inputs: { issues: [open4] },
      plan: ['- closed #4'],
    },
    {
      name: 'a breach answered on this value before',
      inputs: { asks: [breach('a')], issues: [issue(2, breach('a'), resolved('wait'), 'closed')] },
      plan: ['breach settled'],
    },
    {
      name: 'a breach that came back after it was withdrawn',
      inputs: {
        asks: [breach('a')],
        issues: [issue(2, breach('a'), { ...mark(earlier), resolved: 'withdrawn' }, 'closed')],
      },
      plan: ['breach created'],
    },
    {
      name: 'a suppression nobody answered for 14 days',
      inputs: { asks: [suppression('a')], issues: [issue(5, suppression('a'), mark(earlier))] },
      plan: ['suppression closed #5 reject'],
    },
    {
      name: 'a second topic on a subject with an open decision',
      inputs: { asks: [suppression('a')], issues: [issue(5, breach('a'), mark(earlier))] },
      plan: ['- closed #5', 'suppression deferred'],
    },
  ])('plans $name', ({ inputs, plan }) => {
    const steps = planDecisions({
      asks: [],
      issues: [],
      comments: new Map(),
      writers: new Set(['owner']),
      now,
      ...inputs,
    });
    expect(steps.map(line)).toEqual(plan);
  });

  it('asks with the question, the answer commands, and the default', () => {
    const [step] = planDecisions({ ...empty, asks: [breach('a')] });
    const write = step?.writes[0];
    expect(write?.kind === 'issue-create' && write.payload).toMatchObject({
      title: 'Decision: a is in breach',
      labels: [decisionLabel],
      role: 'decision',
    });
    const body = write ? (renderWrite(write).payload as { body: string }).body : '';
    expect(body).toContain('`/tolva accept [reason]`');
    expect(body).toContain('`/tolva hold [reason]`');
    expect(body).toContain('Without an answer, tolva waits');
    expect(body).toContain(
      `<!-- tolva:decision version=7 since=${now} asked=${now} topic=breach -->`,
    );
    expect(body).toContain(
      `<!-- tolva:fingerprint ${decisionFingerprint(breach('a').decision)} -->`,
    );
  });

  it('states the deadline of a default that applies', () => {
    const [step] = planDecisions({ ...empty, asks: [suppression('a')] });
    const write = step?.writes[0];
    expect(write?.kind === 'issue-create' && write.payload.body).toContain(
      'Without an answer by 2026-12-14, tolva applies `reject`: it will drop the suppression.',
    );
  });

  it('records the resolution, comments, and closes the issue', () => {
    const [step] = planDecisions({
      ...empty,
      asks: [breach('a')],
      issues: [open4],
      comments: said('/tolva accept'),
    });
    expect(step?.writes.map((write) => write.kind)).toEqual([
      'issue-update',
      'comment',
      'issue-close',
    ]);
    const [update, comment] = step?.writes ?? [];
    expect(update?.kind === 'issue-update' && update.payload).toMatchObject({
      decision: { resolved: 'accept' },
    });
    expect(update?.kind === 'issue-update' && update.payload.body).toBeUndefined();
    expect(comment?.kind === 'comment' && comment.payload.body).toContain('@owner chose `accept`');
  });

  it('holds by labeling the issue instead of closing it', () => {
    const [step] = planDecisions({
      ...empty,
      asks: [breach('a')],
      issues: [open4],
      comments: said('/tolva hold'),
    });
    expect(step?.writes.at(-1)).toMatchObject({
      kind: 'label',
      subject: { kind: 'issue', number: 4 },
      payload: { add: ['tolva:hold'], remove: [] },
    });
  });
});

const empty = { asks: [], issues: [], comments: new Map(), writers: new Set(['owner']), now };

function breach(id: string, version = '7'): Ask {
  return {
    decision: { topic: breachTopic.id, subject: { kind: 'indicator', id }, version },
    title: `Decision: ${id} is in breach`,
    question: `\`${id}\` is in breach`,
    context: [],
  };
}

function suppression(id: string): Ask {
  return {
    decision: { topic: suppressionTopic.id, subject: { kind: 'indicator', id } },
    title: `Decision: suppress ${id}`,
    question: `Suppress \`${id}\`?`,
    context: ['- learned from #3'],
  };
}

function mark(at: string): DecisionMark {
  return { since: at, asked: at };
}

function resolved(verb: string): DecisionMark {
  return { ...mark(earlier), version: '7', resolved: verb };
}

function issue(number: number, ask: Ask, at: DecisionMark, state: Issue['state'] = 'open'): Issue {
  const topic = ask.decision.topic === 'breach' ? breachTopic : suppressionTopic;
  const withVersion = ask.decision.version && !at.version ? { ...at, version: '7' } : at;
  const marked = { ...withVersion, topic: topic.id };
  const draft = decisionDraft(decisionFingerprint(ask.decision), ask, topic, marked);
  return {
    number,
    url: `https://github.com/o/r/issues/${number}`,
    title: draft.title,
    body: issueBody(draft),
    labels: [decisionLabel],
    state,
  };
}

const open4 = issue(4, breach('a'), mark(yesterday));

function said(body: string, author = 'owner'): Map<number, DecisionComment[]> {
  return new Map([[4, [{ author, body, createdAt: now }]]]);
}

function line(step: ReturnType<typeof planDecisions>[number]): string {
  const applied = step.applied && [step.applied.verb, step.applied.by && `by ${step.applied.by}`];
  return [step.topic ?? '-', step.outcome, step.number && `#${step.number}`, ...(applied || [])]
    .filter(Boolean)
    .join(' ');
}
