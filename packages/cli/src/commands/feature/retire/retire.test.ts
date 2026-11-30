import { parseFeature, type FeatureFile } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { featureText, pushingRepository, runIn } from '../lifecycle.fixtures.ts';
import { featureRetireCommand } from './index.ts';
import { retiredFeature } from './plan.ts';

const text = featureText('order-cancel', 'invariant', ['cancels', 'refuses']);
const cancel: FeatureFile = { ...parseFeature('.tolva/features/order-cancel.md', text), text };

describe('retiredFeature', () => {
  it('marks the feature retired and lists its claims, the reason, and the evidence', () => {
    const evidence = {
      tests: [{ feature: 'order-cancel', path: 'src/cancel.test.ts', line: 3 }],
      cases: '.tolva/features/order-cancel.cases.yml',
    };
    const pull = retiredFeature(cancel, evidence, 'Orders are final now.');
    expect(pull.branch).toBe('tolva/features/retire-order-cancel');
    const [change] = pull.changes;
    expect(parseFeature(change?.path ?? '', change?.content ?? '')).toMatchObject({
      status: 'retired',
      claims: ['cancels', 'refuses'],
      issues: [],
    });
    expect(pull.body).toContain('**Reason**: Orders are final now.');
    expect(pull.body).toContain('- cancels\n- refuses');
    expect(pull.body).toContain('- `src/cancel.test.ts:3`');
    expect(pull.body).toContain('- `.tolva/features/order-cancel.cases.yml` (claim cases)');
  });

  it('says when no evidence goes with it', () => {
    const pull = retiredFeature(cancel, { tests: [] });
    expect(pull.body).toContain('No test or claim case backs it');
    expect(pull.body).not.toContain('**Reason**');
  });
});

describe('feature:retire', () => {
  const files = {
    '.tolva/features/order-cancel.md': text,
    '.tolva/features/order-cancel.cases.yml': '- { claim: cancels, run: node a.js }\n',
    '.tolva/features/order-list.md': featureText('order-list', 'retired', ['lists']),
    'src/cancel.test.ts': "it('cancels', () => {}); // @feature order-cancel\n",
  };

  it('opens a pull request retiring the feature with the evidence going with it', async () => {
    const { root, git, forge } = await pushingRepository(files);
    const command = featureRetireCommand(async () => forge);
    const argv = ['feature:retire', 'order-cancel', '--reason', 'Orders are final now.'];
    const { code, out } = await runIn(root, command, argv);
    expect(code).toBe(0);
    expect(out).toContain('Opened https://github.com/o/r/pull/3: order-cancel becomes retired');
    git('fetch', '-q', 'origin');
    const retired = git(
      'show',
      'origin/tolva/features/retire-order-cancel:.tolva/features/order-cancel.md',
    );
    expect(parseFeature('a.md', retired).status).toBe('retired');
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input?.body).toContain('- `src/cancel.test.ts:1`');
    expect(input?.body).toContain('- `.tolva/features/order-cancel.cases.yml` (claim cases)');
  });

  it.each([
    ['an unknown feature', 'order-export', 'no feature "order-export" on the default branch'],
    ['a retired feature', 'order-list', 'order-list is retired already'],
  ])('refuses %s', async (_, id, message) => {
    const { root, forge } = await pushingRepository(files);
    const { code, err } = await runIn(
      root,
      featureRetireCommand(async () => forge),
      ['feature:retire', id],
    );
    expect(code).toBe(2);
    expect(err).toContain(message);
  });
});
