import { planFixes, runCheck, type Ecosystem, type Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from './check.fixtures.ts';
import { memoryFs } from './fs.fixtures.ts';
import { repository } from './repository/index.ts';

const gems: Ecosystem = { id: 'gems', updateEcosystems: { bundler: 'bundler' } };

async function fixed(files: Record<string, string>, facts = noFacts) {
  const fs = memoryFs(files);
  const modules = [repository];
  const report = await runCheck({ modules, fs, facts, ecosystems: [gems] });
  const signals = report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
  return planFixes(modules, signals, { fs, facts });
}

describe('deterministic fixes', () => {
  it('adds missing ecosystems to the Dependabot config, keeping its existing entries', async () => {
    const dependabot =
      'version: 2\nupdates:\n  # npm first\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: daily\n';
    const { edits } = await fixed(
      { '.github/dependabot.yml': dependabot, LICENSE: '', 'README.md': '' },
      { ...noFacts, packageManagers: ['npm', 'bundler'] },
    );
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
});
