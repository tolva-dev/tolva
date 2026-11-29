import {
  outputOf,
  signalOf,
  type Ecosystem,
  type RepoFacts,
  type Rule,
  type UpdateBot,
} from '@tolva/core';
import { repositoryFiles, type UpdateConfigs } from './files.ts';

/** Update ecosystems of facts no ecosystem owns yet: container images and CI workflows. */
const sharedUpdateEcosystems: Record<string, string> = {
  docker: 'docker',
  'github-actions': 'github-actions',
};

export const uncoveredEcosystem: Rule = {
  id: 'repository/uncovered-ecosystem',
  summary: 'Package ecosystems that no dependency update tool watches',
  aspect: 'security',
  severity: 'medium',
  uses: [repositoryFiles.id],
  detect: (input) => {
    const { updates } = outputOf(input, repositoryFiles);
    if (updates.present.includes('all')) return [];
    const covered = new Set(listed(updates).flatMap((config) => config.ecosystems));
    return expectedEcosystems(input.facts, input.ecosystems)
      .filter((ecosystem) => !covered.has(ecosystem))
      .map((ecosystem) =>
        signalOf(uncoveredEcosystem, 'repository', {
          target: { kind: 'ecosystem', id: ecosystem },
          location: locationOf(updates),
          message: `No ${updates.bots.join(' or ') || 'dependency'} updates for ${ecosystem}`,
          value: { ecosystem },
          key: [ecosystem],
          fixable: updates.addable ? 'deterministic' : 'none',
        }),
      );
  },
  fix: async (signal, { fs, bots = [] }) => {
    const ecosystem = String(signal.value.ecosystem ?? '');
    const config = adder(bots);
    return ecosystem && config?.add ? config.add(fs, ecosystem) : [];
  },
};

function listed(updates: UpdateConfigs) {
  return updates.present.flatMap((config) => (config === 'all' ? [] : [config]));
}

function locationOf(updates: UpdateConfigs) {
  const [first] = listed(updates);
  return first ? { path: first.path, startLine: 1 } : null;
}

/** The first bot whose configuration can take another ecosystem. */
function adder(bots: readonly UpdateBot[]) {
  return bots.map((bot) => bot.config).find((config) => config?.add);
}

function expectedEcosystems(facts: RepoFacts, ecosystems: readonly Ecosystem[]): string[] {
  const byFact = Object.assign(
    {},
    ...ecosystems.map((ecosystem) => ecosystem.updateEcosystems ?? {}),
    sharedUpdateEcosystems,
  ) as Record<string, string>;
  const markers = [...facts.packageManagers, ...facts.ci];
  return [...new Set(markers.flatMap((marker) => byFact[marker] ?? []))];
}
