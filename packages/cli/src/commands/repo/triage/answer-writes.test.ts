import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { ideaAnswerWrites, type IdeaVerb } from './answer-writes.ts';

const triaged = ['tolva:idea', 'tolva:triage:in-scope'];
const parked = [...triaged, 'tolva:parked'];

function idea(labels: string[]): Issue {
  return { number: 4, url: 'u', title: 't', body: '', labels, state: 'open' };
}

describe('ideaAnswerWrites', () => {
  it.each<[string, IdeaVerb, string[], unknown]>([
    ['discuss', 'discuss', triaged, { add: ['tolva:discussing'], remove: [] }],
    [
      'discuss a parked idea',
      'discuss',
      parked,
      { add: ['tolva:discussing'], remove: ['tolva:parked'] },
    ],
    ['park', 'park', triaged, { add: ['tolva:parked'], remove: [] }],
    ['drop', 'drop', parked, {}],
  ])('%s: the effect guarded by the labels, then the comment', (_name, verb, labels, payload) => {
    const answer = { verb, by: 'owner', at: '2026-11-03', reason: 'because' };
    const [effect, comment] = ideaAnswerWrites(idea(labels), verb, answer);
    expect(effect).toMatchObject({
      kind: verb === 'drop' ? 'issue-close' : 'label',
      payload,
      expected: { labels },
    });
    expect(comment).toMatchObject({ kind: 'comment', subject: { kind: 'issue', number: 4 } });
    expect(comment?.payload).toMatchObject({ body: expect.stringContaining('Reason: because') });
  });
});
