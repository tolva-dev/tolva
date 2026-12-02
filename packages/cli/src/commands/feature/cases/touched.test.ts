import { describe, expect, it } from 'vitest';
import { isCasesBranch, markedFeatures } from './proposed.ts';
import { touchedBy, type Change } from './touched.ts';

const featureOf = (id: string) => ({
  feature: {
    ...{ path: `.tolva/features/${id}.md`, id, status: 'goal' as const, title: id },
    ...{ description: '', claims: ['c'], issues: [] },
  },
});
const features = ['order-list', 'order-cancel'].map(featureOf);
const change = (overrides: Partial<Change>): Change => ({
  title: 'Fix things',
  body: '',
  headRef: 'fix',
  files: [],
  ...overrides,
});

describe('touchedBy', () => {
  it.each([
    ['its feature file', { files: ['.tolva/features/order-list.md'] }, ['order-list']],
    ['a source file named after it', { files: ['src/order_list.ts'] }, ['order-list']],
    ['the body of a Build implementation', { body: '- `order-cancel`: claim' }, ['order-cancel']],
    ['its branch', { headRef: 'fix/order-list' }, ['order-list']],
    ['a longer word only', { files: ['src/border-listing.ts'] }, []],
    ['nothing about it', { files: ['README.md'] }, []],
  ])('finds a feature through %s', (_name, overrides, ids) => {
    const touched = touchedBy(features, change(overrides));
    expect(touched.map(({ feature: { id } }) => id)).toEqual(ids);
  });
});

describe('markedFeatures', () => {
  it.each([
    ['its markers', 'x\n<!-- tolva:claim-cases order-list -->', new Set(['order-list'])],
    ['no marker, as older proposals', 'Cases drafted.', 'all'],
  ])('reads %s', (_name, body, proposed) => {
    expect(markedFeatures(body)).toEqual(proposed);
  });
});

describe('isCasesBranch', () => {
  it.each([
    ['tolva/claim-cases', true],
    ['tolva/claim-cases-pr-5', true],
    ['tolva/build/1-a', false],
  ])('%s → %s', (branch, expected) => {
    expect(isCasesBranch(branch)).toBe(expected);
  });
});
