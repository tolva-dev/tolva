import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem, type Provider } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/core/testing';
import { lint, linters } from './index.ts';

const provider = (id: string, language: string): Provider => ({
  id,
  appliesTo: (facts) => facts.languages.includes(language),
  run: async () => [],
});

const ecosystemOf = (id: string, module: string, providers: Provider[]): Ecosystem => ({
  id,
  moduleRules: [{ module, providers, rules: [] }],
});

const ecosystems = [
  ecosystemOf('python', 'lint', [provider('ruff', 'python')]),
  ecosystemOf('javascript', 'unused', [provider('knip', 'typescript')]),
  ecosystemOf('go', 'lint', [provider('golangci-lint', 'go')]),
];

describe('lint module', () => {
  it('lists the providers the ecosystems add to it, in load order', () => {
    expect(linters(ecosystems).map((each) => each.id)).toEqual(['ruff', 'golangci-lint']);
  });

  it.each([
    [['go'], true],
    [['python', 'typescript'], true],
    [['typescript'], false],
    [[], false],
  ])('applies to %j: %s', (languages, expected) => {
    expect(lint.appliesTo({ ...noFacts, languages }, ecosystems)).toBe(expected);
  });

  it('does not apply without an ecosystem that adds a linter', async () => {
    const report = await runCheck({ modules: [lint], fs: memoryFs({}), facts: noFacts });
    expect(report.modules).toEqual([{ id: 'lint', status: 'skipped', reason: 'not applicable' }]);
  });
});
