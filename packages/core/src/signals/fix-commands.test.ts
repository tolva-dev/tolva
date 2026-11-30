import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts } from '../testing.fixtures.ts';
import type { Module, Rule } from '../contracts/module.ts';
import { planFixes } from './fix.ts';
import { settleCommands, type PlannedCommand } from './fix-commands.ts';
import type { Signal } from './signal.ts';

const signal = (fingerprint: string, rule = 'toy/dedupe'): Signal => ({
  rule,
  module: 'toy',
  severity: 'low',
  target: { kind: 'package', id: fingerprint },
  location: { path: 'toy.lock' },
  message: '',
  value: {},
  fingerprint,
  fixable: 'deterministic',
});
const dedupe: Rule = {
  id: 'toy/dedupe',
  summary: '',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [],
  detect: () => [],
  fix: async ({ fingerprint }) => [
    { path: 'notes.txt', content: fingerprint },
    { command: 'toypm', args: ['dedupe'] },
  ],
};
const toy: Module = {
  id: 'toy',
  summary: '',
  appliesTo: () => true,
  providers: [],
  rules: [dedupe],
};

describe('planFixes with commands', () => {
  it('plans each command once for every signal that asked for it, apart from the edits', async () => {
    const plan = await planFixes([toy], [signal('a'), signal('b')], {
      fs: memoryFs({}),
      facts: noFacts,
    });
    expect(plan.edits).toEqual([{ path: 'notes.txt', content: 'b' }]);
    expect(plan.commands).toEqual([
      { command: 'toypm', args: ['dedupe'], fingerprints: ['a', 'b'] },
    ]);
    expect(plan.results.map((result) => result.status)).toEqual(['fixed', 'fixed']);
  });
});

describe('settleCommands', () => {
  const command: PlannedCommand = { command: 'toypm', args: [], fingerprints: ['a'] };
  const results = [
    { fingerprint: 'a', rule: 'toy/dedupe', status: 'fixed' as const },
    { fingerprint: 'b', rule: 'toy/dedupe', status: 'fixed' as const },
  ];

  it.each([
    [{ status: 'ran' as const }, 'fixed', undefined],
    [
      { status: 'skipped' as const, detail: 'toypm is not installed' },
      'unfixable',
      'toypm is not installed',
    ],
    [{ status: 'failed' as const, detail: 'toypm exited with 1' }, 'failed', 'toypm exited with 1'],
  ])('marks the fixes of a command that %o', (outcome, status, detail) => {
    const [a, b] = settleCommands(results, [{ command, outcome }]);
    expect([a?.status, a?.detail]).toEqual([status, detail]);
    expect(b).toEqual(results[1]);
  });
});
