import { decisionFingerprint, type Asker, type DecisionMark, type Topic } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { issueBody } from '../../../runtime/issues/issues.ts';
import type { Ask } from './asks.ts';
import { decisionDraft, decisionLabel } from './body.ts';
import { planDecisions } from './plan.ts';
import { pluginAsks } from './plugin-asks.ts';

const now = '2026-11-30T12:00:00.000Z';
const earlier = '2026-11-01T09:00:00.000Z';
const input = { fs: memoryFs({}), indicators: [], records: [] };

const topic: Topic = {
  id: 'train:release',
  options: [{ verb: 'ship', summary: 'open the release issue' }, { verb: 'skip' }],
  answeredBy: 'writers',
  default: { verb: 'ship', afterDays: 3 },
};

describe('pluginAsks', () => {
  it("asks each asker's decisions of its topic, with the facts as lines", async () => {
    const [ask] = await pluginAsks([asker()], input);
    expect(ask).toMatchObject({
      decision: { topic: topic.id, subject: { kind: 'repository' }, version: 'v1' },
      title: 'Release?',
      context: ['- 2 changes'],
    });
  });

  it('names the asker that failed', async () => {
    const failing = { ...asker(), ask: () => Promise.reject(new Error('no changelog')) };
    await expect(pluginAsks([failing], input)).rejects.toThrow(
      'asker train:asker failed: no changelog',
    );
  });
});

describe('planDecisions with plugin asks', () => {
  it('asks under the shared quota, rendering the topic options', async () => {
    const [ask] = await pluginAsks([asker()], input);
    const steps = planDecisions({ ...inputs([]), asks: [ask as Ask, otherAsk(ask as Ask)] });
    expect(steps.map((step) => step.outcome)).toEqual(['created', 'deferred']);
    const write = steps[0]?.writes[0];
    expect(write?.kind === 'issue-create' && write.payload.body).toContain(
      '`/tolva ship [reason]`: open the release issue',
    );
  });

  it('hands the chosen option to the effect and performs its writes before closing', async () => {
    const apply = vi.fn(() => [
      { kind: 'comment' as const, body: 'shipping' },
      { kind: 'issue' as const, key: 'v1', title: 'Tag v1', body: 'tag it' },
    ]);
    const [ask] = await pluginAsks([asker({ apply })], input);
    const [step] = planDecisions(inputs([ask as Ask], '/tolva ship now please'));
    expect(apply).toHaveBeenCalledWith({
      topic: topic.id,
      subject: { kind: 'repository' },
      version: 'v1',
      verb: 'ship',
      reason: 'now please',
      by: 'owner',
      issue: 4,
    });
    expect(step?.writes.map((write) => [write.kind, write.source.action])).toEqual([
      ['issue-update', undefined],
      ['comment', undefined],
      ['comment', 'train:asker'],
      ['issue-create', 'train:asker'],
      ['issue-close', undefined],
    ]);
  });

  it('applies the default through the effect, with no author', async () => {
    const apply = vi.fn(() => undefined);
    const [ask] = await pluginAsks([asker({ apply })], input);
    const [step] = planDecisions(inputs([ask as Ask]));
    expect(step?.applied).toEqual({ verb: 'ship' });
    expect(apply).toHaveBeenCalledWith(expect.not.objectContaining({ by: expect.anything() }));
  });

  it('records the answer only when the asker has no effect', async () => {
    const [ask] = await pluginAsks([asker()], input);
    const [, comment] = planDecisions(inputs([ask as Ask], '/tolva skip'))[0]?.writes ?? [];
    expect(comment?.kind === 'comment' && comment.payload.body).toContain(
      'the answer is recorded here and in the run log',
    );
  });
});

function asker(extra: Partial<Asker> = {}): Asker {
  const ask = { subject: { kind: 'repository' as const }, version: 'v1', title: 'Release?' };
  return {
    id: 'train:asker',
    topic: topic.id,
    ask: async () => [{ ...ask, question: 'Ship?', facts: ['2 changes'] }],
    ...extra,
  };
}

function otherAsk(ask: Ask): Ask {
  return { ...ask, decision: { ...ask.decision, subject: { kind: 'indicator', id: 'x' } } };
}

/** The asks, each already open in issue #4, and an answer to it. */
function inputs(asks: Ask[], answer?: string) {
  const comments = answer ? [{ author: 'owner', body: answer, createdAt: now }] : [];
  const issues = asks.map(opened);
  return { asks, issues, comments: new Map([[4, comments]]), writers, now, topics: [topic] };
}

const writers = new Set(['owner']);

function opened(ask: Ask): Issue {
  const mark: DecisionMark = { since: earlier, asked: earlier, version: 'v1', topic: topic.id };
  const draft = decisionDraft(decisionFingerprint(ask.decision), ask, topic, mark);
  const body = issueBody(draft);
  return { number: 4, url: 'u', title: draft.title, body, labels: [decisionLabel], state: 'open' };
}
