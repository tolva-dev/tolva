import { outputOf, type Ecosystem, type RepoFacts, type Rule } from '@tolva/core';
import { isSeq, parseDocument } from 'yaml';
import { signalOf } from '../shared/signal.ts';
import { repositoryFiles } from './files.ts';

/** Update ecosystems of facts no ecosystem owns yet: container images and CI workflows. */
const sharedUpdateEcosystems: Record<string, string> = {
  docker: 'docker',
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
  brief:
    'Write a README.md that says what the repository is for and how to install, use, and develop it, based only on the code and its configuration.',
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
    return expectedEcosystems(input.facts, input.ecosystems)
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
  fix: async (signal, { fs }) => {
    const ecosystem = String(signal.value.ecosystem ?? '');
    if (!ecosystem) return [];
    const [yml, yaml] = await Promise.all([
      fs.read(dependabotPath),
      fs.read('.github/dependabot.yaml'),
    ]);
    const path =
      yml === undefined && yaml !== undefined ? '.github/dependabot.yaml' : dependabotPath;
    return [{ path, content: withEcosystem(yml ?? yaml, ecosystem) }];
  },
};

const dependabotPath = '.github/dependabot.yml';

function withEcosystem(existing: string | undefined, ecosystem: string): string {
  const document = parseDocument(existing ?? 'version: 2\nupdates: []\n');
  const entry = {
    'package-ecosystem': ecosystem,
    directory: '/',
    schedule: { interval: 'weekly' },
  };
  const updates = document.get('updates');
  if (isSeq(updates)) updates.add(document.createNode(entry));
  else document.set('updates', document.createNode([entry]));
  if (isSeq(document.get('updates'))) (document.get('updates') as { flow?: boolean }).flow = false;
  return String(document);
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
