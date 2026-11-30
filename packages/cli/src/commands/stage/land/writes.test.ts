import type { Action } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { landWrites } from './writes.ts';

const pull = pullDetails({ number: 5, headSha: 'h1' });

function action(kind: Action['kind'], progress: string, labels: string[]): Action {
  const facts = kind === 'label' ? {} : { head: 'h1', base: 'b1' };
  return {
    kind,
    subject: '#5',
    expected: { ...facts, labels },
    reason: 'r',
    payload: { progress },
  };
}

const shape = (writes: ReturnType<typeof landWrites>) =>
  writes.map((write) => [write.kind, write.kind === 'label' ? write.payload : {}, write.expected]);

describe('landWrites', () => {
  it('swaps the progress label before updating the branch', () => {
    expect(
      shape(landWrites(pull, action('update-base', 'tolva:updating', ['tolva:queued']))),
    ).toEqual([
      [
        'label',
        { add: ['tolva:updating'], remove: ['tolva:queued'] },
        { head: 'h1', base: 'b1', labels: ['tolva:queued'] },
      ],
      ['update-branch', {}, { head: 'h1', base: 'b1' }],
    ]);
  });

  it('labels merging, merges, then clears the label', () => {
    expect(shape(landWrites(pull, action('merge', 'tolva:merging', ['bug'])))).toEqual([
      [
        'label',
        { add: ['tolva:merging'], remove: [] },
        { head: 'h1', base: 'b1', labels: ['bug'] },
      ],
      ['merge', {}, { head: 'h1', base: 'b1' }],
      ['label', { add: [], remove: ['tolva:merging'] }, { labels: ['bug', 'tolva:merging'] }],
    ]);
  });

  it('writes no label change when the labels already show the step', () => {
    const writes = landWrites(pull, action('update-base', 'tolva:updating', ['tolva:updating']));
    expect(writes.map((write) => write.kind)).toEqual(['update-branch']);
  });

  it('escalates with needs-human in place of the progress label', () => {
    const writes = landWrites(pull, action('escalate', '', ['tolva:merging']));
    expect(shape(writes)[0]).toEqual([
      'label',
      { add: ['tolva:needs-human'], remove: ['tolva:merging'] },
      { head: 'h1', base: 'b1', labels: ['tolva:merging'] },
    ]);
    expect(writes.map((write) => write.kind)).toEqual(['label', 'summary-comment']);
  });

  it('turns a label action into one label write', () => {
    expect(shape(landWrites(pull, action('label', '', ['tolva:queued'])))).toEqual([
      ['label', { add: [], remove: ['tolva:queued'] }, { labels: ['tolva:queued'] }],
    ]);
  });
});
