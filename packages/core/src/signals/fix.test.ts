import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts } from '../testing.fixtures.ts';
import type { FixContext, Module, Rule } from '../contracts/module.ts';
import { planFixes } from './fix.ts';
import type { Signal } from './signal.ts';

const signal = (rule: string): Signal => ({
  rule,
  module: 'toy',
  severity: 'low',
  target: { kind: 'package', id: rule },
  location: { path: 'toy.lock' },
  message: '',
  value: {},
  fingerprint: `fp-${rule}`,
  fixable: 'deterministic',
});
const rule = (id: string, fix: NonNullable<Rule['fix']>): Rule => ({
  id,
  summary: '',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [],
  detect: () => [],
  fix,
});
const toy: Module = {
  id: 'toy',
  summary: '',
  appliesTo: () => true,
  providers: [],
  rules: [
    rule('toy/none', async () => []),
    rule('toy/throws', async () => Promise.reject(new Error('cannot parse toy.lock'))),
    rule('toy/rejects-text', async () => Promise.reject('plain failure')),
    rule('toy/globs', async (_signal, { fs }) =>
      (await fs.glob('*.lock')).map((path) => ({ path, content: 'fixed' })),
    ),
  ],
};
const context: FixContext = { fs: memoryFs({ 'toy.lock': 'old' }), facts: noFacts };

describe('planFixes', () => {
  it.each([
    ['toy/unknown', 'unfixable', undefined],
    ['toy/none', 'unfixable', undefined],
    ['toy/throws', 'failed', 'cannot parse toy.lock'],
    ['toy/rejects-text', 'failed', 'plain failure'],
    ['toy/globs', 'fixed', undefined],
  ])('settles a %s fix as %s', async (id, status, detail) => {
    const [result] = (await planFixes([toy], [signal(id)], context)).results;
    expect(result).toEqual({
      fingerprint: `fp-${id}`,
      rule: id,
      status,
      ...(detail && { detail }),
    });
  });

  it('writes edits for the files a fix found through the overlay glob', async () => {
    const plan = await planFixes([toy], [signal('toy/globs')], context);
    expect(plan.edits).toEqual([{ path: 'toy.lock', content: 'fixed' }]);
  });
});
