import { describe, expect, it } from 'vitest';
import { actionUpdates } from './updates.ts';

const file = (path: string, removed: string[], added: string[]) => ({ path, added, removed });

describe('actionUpdates', () => {
  it('pairs action references, preferring the version comment over the SHA', () => {
    const path = '.github/workflows/ci.yml';
    const workflow = file(
      path,
      ['      - uses: actions/checkout@aaa # v6.0.0', '      - uses: actions/setup-node@v4'],
      ['      - uses: actions/checkout@bbb # v7.0.1', '      - uses: actions/setup-node@v5'],
    );
    expect([workflow, file('src/a.ts', ['x'], ['y'])].flatMap(actionUpdates.read)).toEqual([
      { ecosystem: 'github-actions', name: 'actions/checkout', from: 'v6.0.0', to: 'v7.0.1', path },
      { ecosystem: 'github-actions', name: 'actions/setup-node', from: 'v4', to: 'v5', path },
    ]);
  });

  it('diffs the two refs on the forge, or says the comparison failed', async () => {
    const update = { ecosystem: 'github-actions', name: 'a/b', from: 'v1', to: 'v2', path: '' };
    const run = async () => '';
    const fetch = () => Promise.reject(new Error('offline'));
    const compared = await actionUpdates.upstream(update, {
      run,
      fetch,
      compare: async () => [{ filename: 'action.yml', patch: '+  node24' }, { filename: 'x.bin' }],
    });
    expect(compared.diff).toBe('--- action.yml\n+  node24\n--- x.bin\n(binary or too large)');
    const failed = await actionUpdates.upstream(update, {
      run,
      fetch,
      compare: () => Promise.reject(new Error('404')),
    });
    expect(failed.diff).toBe('compare failed');
  });
});
