import { describe, expect, it } from 'vitest';
import { pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import type { LandSnapshot } from './snapshot.ts';
import { decideLandStep } from './steps.ts';

const snapshot = (overrides: Partial<LandSnapshot> = {}): LandSnapshot => ({
  pull: pullDetails(),
  verified: true,
  verifying: false,
  allowed: true,
  rule: 0,
  repairable: true,
  head: 'h1',
  base: 'b1',
  labels: [],
  ...overrides,
});

const behind = pullDetails({ mergeability: 'behind' });
const conflict = pullDetails({ mergeability: 'conflict' });

describe('Land progress labels', () => {
  it.each([
    ['merging', snapshot(), 'merge', 'tolva:merging'],
    ['updating', snapshot({ pull: behind }), 'update-base', 'tolva:updating'],
    ['queued', snapshot({ pull: behind, ahead: 3 }), 'label', 'tolva:queued'],
    [
      'queued, after updating',
      snapshot({ pull: behind, ahead: 3, labels: ['tolva:updating'] }),
      'label',
      'tolva:queued',
    ],
    [
      'escalated',
      snapshot({ repairable: false, pull: conflict, labels: ['tolva:queued'] }),
      'escalate',
      '',
    ],
    [
      'merged',
      snapshot({ pull: pullDetails({ state: 'merged' }), labels: ['tolva:merging'] }),
      'label',
      '',
    ],
    [
      'closed',
      snapshot({ pull: pullDetails({ state: 'closed' }), labels: ['tolva:queued'] }),
      'label',
      '',
    ],
    ['failed verification', snapshot({ verified: false, labels: ['tolva:updating'] }), 'label', ''],
    ['no longer allowed', snapshot({ allowed: false, labels: ['tolva:merging'] }), 'label', ''],
    [
      'two progress labels',
      snapshot({ pull: behind, ahead: 3, labels: ['tolva:queued', 'tolva:merging'] }),
      'label',
      'tolva:queued',
    ],
  ])('%s decides %s with progress %j', (_name, input, kind, progress) => {
    expect(decideLandStep(input).action).toMatchObject({ kind, payload: { progress } });
  });

  it.each([
    ['queued and shown so', snapshot({ pull: behind, ahead: 3, labels: ['tolva:queued'] })],
    [
      'verified again after the update',
      snapshot({ verified: false, verifying: true, labels: ['tolva:updating'] }),
    ],
    [
      'mergeability being computed',
      snapshot({ pull: pullDetails({ mergeability: 'unknown' }), labels: ['tolva:updating'] }),
    ],
    ['never in Land', snapshot({ verified: false, verifying: true })],
    ['merged without a label', snapshot({ pull: pullDetails({ state: 'merged' }) })],
  ])('decides nothing when %s', (_name, input) => {
    expect(decideLandStep(input).action).toBeUndefined();
  });

  it('expects the labels it saw on a label action', () => {
    const decided = decideLandStep(snapshot({ pull: behind, ahead: 3, labels: ['bug'] }));
    expect(decided.action?.expected).toEqual({ labels: ['bug'] });
  });
});
