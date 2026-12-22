import { planFixes, runCheck, type Ecosystem, type RepoFacts, type Signal } from '@tolva/core';
import { repository } from '@tolva/plugin-checks-repository';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../cli/io.fixtures.ts';
import { builtins } from './index.ts';

const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
const gems: Ecosystem = { id: 'gems', updateEcosystems: { bundler: 'bundler' } };
const { bots } = builtins;

async function fixed(files: Record<string, string>, facts = noFacts) {
  const fs = memoryFs(files);
  const modules = [repository];
  const report = await runCheck({ modules, fs, facts, ecosystems: [gems], bots });
  const signals = report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
  return { signals, ...(await planFixes(modules, signals, { fs, facts, bots })) };
}

describe('repository/uncovered-ecosystem over the built-in update bots', () => {
  it('adds missing ecosystems to the Dependabot config, keeping its existing entries', async () => {
    const dependabot =
      'version: 2\nupdates:\n  # npm first\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: daily\n';
    const { edits, signals } = await fixed(
      { '.github/dependabot.yml': dependabot, LICENSE: '', 'README.md': '' },
      { ...noFacts, packageManagers: ['npm', 'bundler'] },
    );
    expect(signals.map((s) => [s.message, s.location?.path])).toEqual([
      ['No Dependabot or Renovate updates for bundler', '.github/dependabot.yml'],
    ]);
    const content = edits[0]?.content ?? '';
    expect(content).toContain('# npm first');
    expect(content).toContain('- package-ecosystem: bundler');
    expect(content).toContain('interval: weekly');
  });

  it('creates a Dependabot config when there is none, and leaves unfixable signals alone', async () => {
    const { edits, results } = await fixed(
      { 'main.rb': '' },
      { ...noFacts, packageManagers: ['bundler'] },
    );
    expect(edits).toEqual([
      {
        path: '.github/dependabot.yml',
        content: expect.stringContaining('package-ecosystem: bundler'),
      },
    ]);
    expect(results.find((r) => r.rule === 'repository/missing-license')?.status).toBe('unfixable');
  });

  it('reports nothing once Renovate is configured', async () => {
    const files = { 'renovate.json': '{}', LICENSE: '', 'README.md': '' };
    const { signals } = await fixed(files, { ...noFacts, packageManagers: ['bundler'] });
    expect(signals).toEqual([]);
  });
});
