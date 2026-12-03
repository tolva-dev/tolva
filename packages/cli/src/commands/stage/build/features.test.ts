import { parseFeature, type FeatureFile } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { featureFiles } from './feature-files.ts';
import { approvedIdeas, featureStep } from './feature-step.ts';
import { featuresPull, mergedComment } from './feature-writes.ts';
import { approvedBody, draft } from './build.fixtures.ts';
import { recordedSpec } from './spec-draft.ts';
import { specRevision } from './verdict.ts';

const cancel: FeatureFile = {
  ...parseFeature(
    '.tolva/features/order-cancel.md',
    '---\nid: order-cancel\nstatus: invariant\n---\n# Cancel an order\n\n## Claims\n\n- cancels\n',
  ),
  text: '---\nid: order-cancel\nstatus: invariant\n---\n# Cancel an order\n\n## Claims\n\n- cancels\n',
};

const issue = (labels: string[], number = 5): Issue => ({
  number,
  url: `u/${number}`,
  title: 'Export orders',
  body: approvedBody(),
  labels: ['tolva:discussing', ...labels],
  state: 'open',
});

describe('recordedSpec', () => {
  it('reads back the draft the running summary records for its revision', () => {
    expect(recordedSpec(approvedBody())).toEqual({ draft, spec: specRevision(draft) });
  });

  it.each([
    ['an edited claim', (body: string) => body.replace('exports CSV', 'exports PDF')],
    ['no summary', () => 'Export orders.'],
    ['no draft', (body: string) => body.replace('**Spec draft** · revision', '**Spec**')],
  ])('reads nothing from %s', (_, edit) => {
    expect(recordedSpec(edit(approvedBody()))).toBeUndefined();
  });

  it('reads no claims from a draft without any', () => {
    const empty = { ...draft, acceptanceClaims: [] };
    expect(recordedSpec(approvedBody(empty))?.draft).toEqual(empty);
  });
});

describe('featureFiles', () => {
  it('adds new features as goal and the missing claims to existing ones', () => {
    const { changes, features } = featureFiles(draft, [cancel]);
    expect(features).toEqual([
      { id: 'order-export', kind: 'added', claims: ['exports CSV'], status: 'goal' },
      { id: 'order-cancel', kind: 'changed', claims: ['emails the owner'], status: 'invariant' },
    ]);
    const parsed = changes.map(({ path, content }) => parseFeature(path, content));
    expect(parsed).toMatchObject([
      { id: 'order-export', status: 'goal', title: 'Order export', claims: ['exports CSV'] },
      { id: 'order-cancel', status: 'invariant', claims: ['cancels', 'emails the owner'] },
    ]);
    expect(parsed.flatMap(({ issues }) => issues)).toEqual([]);
  });

  it.each([
    ['a goal feature', 'goal', 'goal'],
    ['a proposed feature', 'proposed', 'goal'],
    ['a retired feature', 'retired', 'goal'],
  ] as const)('gives the claims of %s and its status', (_, status, next) => {
    const existing = { ...cancel, status, text: cancel.text.replace('invariant', status) };
    const [change] = featureFiles(draft, [existing]).changes.slice(1);
    expect(parseFeature(change?.path ?? '', change?.content ?? '').status).toBe(next);
  });

  it.each([
    ['an invariant feature that has every claim', 'invariant', []],
    ['a proposed feature that has every claim', 'proposed', ['order-cancel']],
  ] as const)('changes %s as needed', (_, status, ids) => {
    const only = { ...draft, acceptanceClaims: [{ feature: 'order-cancel', claim: 'cancels' }] };
    const existing = { ...cancel, status, text: cancel.text.replace('invariant', status) };
    expect(featureFiles(only, [existing]).features.map(({ id }) => id)).toEqual(ids);
  });
});

describe('featureStep', () => {
  const branch = 'tolva/build/features-5';
  const open = [{ number: 8, headSha: 'a', headRef: branch, draft: false }];
  const closed = (merged: boolean) => [
    { number: 8, headRef: branch, body: '', merged, closedAt: '' },
  ];

  it.each([
    ['no pull request', [], [], [], { kind: 'propose' }],
    ['an open one, unlabeled', [], open, [], { kind: 'label', pull: 8 }],
    ['an open one, labeled', ['tolva:features-proposed'], open, [], { kind: 'open', pull: 8 }],
    ['a merged one', ['tolva:features-proposed'], [], closed(true), { kind: 'merged', pull: 8 }],
    ['a declined one', ['tolva:features-proposed'], [], closed(false), { kind: 'closed', pull: 8 }],
    ['a declined one, unlabeled', [], [], closed(false), { kind: 'propose' }],
  ])('is at the right step with %s', (_, labels, opened, done, step) => {
    expect(featureStep(issue(labels), opened, done)).toEqual(step);
  });

  it('lists open approved ideas whose features are not goal yet', () => {
    const ideas = [
      issue(['tolva:spec-approved'], 7),
      issue(['tolva:spec-approved', 'tolva:features-goal'], 6),
      issue([], 4),
      issue(['tolva:spec-approved'], 3),
    ];
    expect(approvedIdeas(ideas).map(({ number }) => number)).toEqual([3, 7]);
    expect(approvedIdeas(ideas, 7).map(({ number }) => number)).toEqual([7]);
  });
});

describe('feature writes', () => {
  it('renders the spec in the pull request body and links the idea', () => {
    const spec = { draft, spec: 'ab12' };
    const { title, body } = featuresPull(issue([]), spec, featureFiles(draft, [cancel]).features);
    expect(title).toBe('feat(tolva): goal features for #5');
    expect(body).toContain('**Merging it is the owners’ approval of these features**');
    expect(body).toContain('**Goal**: Export orders.\n\nAs CSV first.');
    expect(body).toContain('- `order-export` (new)\n  - exports CSV');
    expect(body).toContain(
      '- `order-cancel` (gains claims, stays invariant)\n  - emails the owner',
    );
    expect(body).toContain(
      '`order-cancel` stays `invariant`: **once this is merged, the new claims',
    );
    expect(body.endsWith('Refs #5')).toBe(true);
    expect(mergedComment(8, ['order-export'])).toContain(
      "#8 merged: the spec's features (`order-export`) are now `goal`",
    );
  });
});
