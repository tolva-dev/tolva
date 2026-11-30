import { parseFeature, type FeatureFile } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { featureText, pushingRepository, runIn } from '../lifecycle.fixtures.ts';
import { featureProposeCommand } from './index.ts';
import { proposedFeature } from './plan.ts';

const file = (status: string, claims = ['cancels']): FeatureFile => {
  const text = featureText('order-cancel', status, claims);
  return { ...parseFeature('.tolva/features/order-cancel.md', text), text };
};

describe('proposedFeature', () => {
  const proposing = { id: 'order-cancel', claims: ['cancels', 'emails the owner'] };

  it.each([
    ['no feature', undefined, 'goal', ['cancels', 'emails the owner']],
    ['a proposed feature', file('proposed'), 'goal', ['emails the owner']],
    ['a retired feature', file('retired'), 'goal', ['emails the owner']],
    ['a goal feature', file('goal'), 'goal', ['emails the owner']],
    ['an invariant feature', file('invariant'), 'invariant', ['emails the owner']],
  ] as const)(
    'proposes on %s with its status and the claims it lacks',
    (_, existing, status, claims) => {
      const planned = proposedFeature(proposing, existing);
      expect(planned).toMatchObject({ status, claims });
      const [change] = planned?.pull.changes ?? [];
      const parsed = parseFeature(change?.path ?? '', change?.content ?? '');
      expect(parsed).toMatchObject({ status, claims: ['cancels', 'emails the owner'], issues: [] });
    },
  );

  it('notes that an invariant feature enforces its new claims once merged', () => {
    const planned = proposedFeature(proposing, file('invariant'));
    expect(planned?.pull.body).toContain('**once this is merged, the new claims are enforced');
    expect(proposedFeature(proposing, file('goal'))?.pull.body).not.toContain('enforced');
  });

  it('proposes nothing an approved feature already has, and approves a proposed one', () => {
    const only = { id: 'order-cancel', claims: ['cancels'] };
    expect(proposedFeature(only, file('invariant'))).toBeUndefined();
    expect(proposedFeature(only, file('proposed'))).toMatchObject({ status: 'goal', claims: [] });
  });

  it('titles a new feature from --title, or from its id', () => {
    const titled = proposedFeature({ ...proposing, title: 'Cancel an order' }, undefined);
    expect(titled?.pull.changes[0]?.content).toContain('# Cancel an order');
    expect(proposedFeature(proposing, undefined)?.pull.changes[0]?.content).toContain(
      '# Order cancel',
    );
  });
});

describe('feature:propose', () => {
  const files = { '.tolva/features/order-list.md': featureText('order-list', 'goal', ['lists']) };

  it('opens a pull request adding the feature, whose merge is the approval', async () => {
    const { root, git, forge } = await pushingRepository(files);
    const argv = ['feature:propose', 'order-cancel', '--claim', 'cancels', '--claim', 'refuses'];
    const { code, out } = await runIn(
      root,
      featureProposeCommand(async () => forge),
      argv,
    );
    expect(code).toBe(0);
    expect(out).toContain(
      'Opened https://github.com/o/r/pull/3: order-cancel becomes goal once merged.',
    );
    git('fetch', '-q', 'origin');
    const text = git(
      'show',
      'origin/tolva/features/propose-order-cancel:.tolva/features/order-cancel.md',
    );
    expect(parseFeature('a.md', text)).toMatchObject({
      status: 'goal',
      claims: ['cancels', 'refuses'],
    });
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input).toMatchObject({ head: 'tolva/features/propose-order-cancel', base: 'main' });
    expect(input?.body).toContain('**Merging it is the owner’s approval**');
  });

  it('plans the pull request on a dry run', async () => {
    const { root, forge } = await pushingRepository(files);
    const argv = ['feature:propose', 'order-list', '--claim', 'pages', '--dry-run'];
    const { out } = await runIn(
      root,
      featureProposeCommand(async () => forge),
      argv,
    );
    expect(out).toContain(
      'Would open a pull request from tolva/features/propose-order-list: order-list becomes goal once merged.',
    );
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['no claim', ['order-cancel'], 'give each claim with --claim'],
    ['a bad id', ['Order Cancel', '--claim', 'x'], 'not a feature id'],
    ['nothing new', ['order-list', '--claim', 'lists'], 'already has every claim given'],
  ])('refuses %s', async (_, args, message) => {
    const { root, forge } = await pushingRepository(files);
    const { code, err } = await runIn(
      root,
      featureProposeCommand(async () => forge),
      ['feature:propose', ...args],
    );
    expect(code).toBe(2);
    expect(err).toContain(message);
  });

  it('leaves an open proposal alone', async () => {
    const open = { number: 7, url: 'https://github.com/o/r/pull/7' };
    const { root, forge } = await pushingRepository(files, {
      findOpenPullRequest: vi.fn(async () => open),
    });
    const argv = ['feature:propose', 'order-list', '--claim', 'pages'];
    const { out } = await runIn(
      root,
      featureProposeCommand(async () => forge),
      argv,
    );
    expect(out).toBe(
      'A pull request for order-list is already open: https://github.com/o/r/pull/7',
    );
  });
});
