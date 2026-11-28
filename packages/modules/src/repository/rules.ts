import { outputOf, type RepoFacts, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { repositoryFiles } from './files.ts';

const ecosystemsByFact: Record<string, string> = {
  pnpm: 'npm',
  npm: 'npm',
  yarn: 'npm',
  bundler: 'bundler',
  cargo: 'cargo',
  gradle: 'gradle',
  'github-actions': 'github-actions',
};

export const missingLicense: Rule = {
  id: 'repository/missing-license',
  summary: 'Repositories without a license file',
  aspect: 'maintainability',
  severity: 'medium',
  uses: [repositoryFiles.id],
  detect: (input) => {
    if (outputOf(input, repositoryFiles).root.some((name) => /^(licen[cs]e|copying)/i.test(name)))
      return [];
    const spec = {
      target: { kind: 'repository', id: '.' },
      location: null,
      message: 'No license file',
      key: [],
    };
    return [signalOf(missingLicense, 'repository', { ...spec, fixable: 'none' })];
  },
};

export const missingReadme: Rule = {
  id: 'repository/missing-readme',
  summary: 'Repositories without a README',
  aspect: 'usability',
  severity: 'low',
  uses: [repositoryFiles.id],
  detect: (input) => {
    if (outputOf(input, repositoryFiles).root.some((name) => /^readme/i.test(name))) return [];
    const spec = {
      target: { kind: 'repository', id: '.' },
      location: null,
      message: 'No README',
      key: [],
    };
    return [signalOf(missingReadme, 'repository', { ...spec, fixable: 'agent' })];
  },
};

export const uncoveredEcosystem: Rule = {
  id: 'repository/uncovered-ecosystem',
  summary: 'Package ecosystems that no dependency update tool watches',
  aspect: 'security',
  severity: 'medium',
  uses: [repositoryFiles.id],
  detect: (input) => {
    const files = outputOf(input, repositoryFiles);
    if (files.renovate) return [];
    const covered = new Set(files.dependabotEcosystems ?? []);
    const location = files.dependabotEcosystems
      ? { path: '.github/dependabot.yml', startLine: 1 }
      : null;
    return expectedEcosystems(input.facts)
      .filter((ecosystem) => !covered.has(ecosystem))
      .map((ecosystem) =>
        signalOf(uncoveredEcosystem, 'repository', {
          target: { kind: 'ecosystem', id: ecosystem },
          location,
          message: `No Dependabot or Renovate updates for ${ecosystem}`,
          value: { ecosystem },
          key: [ecosystem],
          fixable: 'deterministic',
        }),
      );
  },
};

function expectedEcosystems(facts: RepoFacts): string[] {
  const markers = [...facts.packageManagers, ...facts.ci];
  return [...new Set(markers.flatMap((marker) => ecosystemsByFact[marker] ?? []))];
}
