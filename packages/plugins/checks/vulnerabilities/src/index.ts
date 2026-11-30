import {
  outputOf,
  signalOf,
  type Ecosystem,
  type Module,
  type Plugin,
  type Rule,
  type Signal,
} from '@tolva/core';
import { osvScanner, osvScannerTool, type Vulnerability } from './osv.ts';
import { osvScannerIgnores } from './osv-ignores.ts';
import { remediesOf, updateCommands, type Remedy } from './updates.ts';

export { osvScanner, osvScannerTool, parseOsvJson, type Vulnerability } from './osv.ts';

export const vulnerableDependency: Rule = {
  id: 'vulnerabilities/vulnerable-dependency',
  summary: 'Locked packages with known vulnerabilities, from OSV-Scanner over every lockfile',
  aspect: 'security',
  severity: 'high',
  uses: [osvScanner.id],
  brief:
    'Upgrade this dependency to a version that fixes the advisory, through the package manager so the manifest and lockfile stay consistent. When the fix needs a new major version, adapt the code to its breaking changes and keep behavior unchanged. Do not suppress the advisory or pin a vulnerable version.',
  detect: (input) => {
    const found = outputOf(input, osvScanner);
    const remedies = remediesOf(found);
    return found.map((each, index) =>
      vulnerabilitySignal(each, remedies[index] ?? {}, input.ecosystems),
    );
  },
  fix: async (signal, { ecosystems = [] }) => {
    const { name, version, updateTo } = signal.value;
    const path = signal.location?.path;
    if (typeof name !== 'string' || typeof version !== 'string' || typeof updateTo !== 'string')
      return [];
    return path ? updateCommands(ecosystems, path, { name, from: version, to: updateTo }) : [];
  },
};

export const vulnerabilities: Module = {
  id: 'vulnerabilities',
  summary: 'Known vulnerabilities of locked dependencies in every lockfile, by OSV-Scanner',
  appliesTo: (facts) =>
    facts.packageManagers.length > 0 || facts.languages.some((language) => language !== 'shell'),
  requires: { tools: [osvScannerTool] },
  providers: [osvScanner],
  rules: [vulnerableDependency],
  ignoreFiles: [osvScannerIgnores],
};

function vulnerabilitySignal(
  found: Vulnerability,
  remedy: Remedy,
  ecosystems: readonly Ecosystem[],
): Signal {
  const { lockfile, ecosystem, name, version, id, aliases, fixed, cvss } = found;
  const signal = signalOf(vulnerableDependency, 'vulnerabilities', {
    target: { kind: 'package', id: `${name}@${version}` },
    location: { path: lockfile, startLine: 1 },
    message: messageOf(found, remedy),
    value: { ecosystem, name, version, id, aliases, fixed, ...remedy, ...(cvss && { cvss }) },
    key: [lockfile, ecosystem, name, id],
    fixable: fixableOf(remedy, updatable(ecosystems, found, remedy)),
  });
  return { ...signal, severity: found.severity };
}

function updatable(ecosystems: readonly Ecosystem[], found: Vulnerability, remedy: Remedy) {
  if (!remedy.updateTo) return false;
  const update = { name: found.name, from: found.version, to: remedy.updateTo };
  return updateCommands(ecosystems, found.lockfile, update).length > 0;
}

function fixableOf(remedy: Remedy, updatable: boolean): Signal['fixable'] {
  if (remedy.updateTo && updatable) return 'deterministic';
  return remedy.fixedIn ? 'agent' : 'none';
}

function messageOf(found: Vulnerability, remedy: Remedy): string {
  const cve = found.aliases.find((alias) => alias.startsWith('CVE-'));
  const advisory = cve ? `${found.id} (${cve})` : found.id;
  const summary = found.summary ? `: ${found.summary}` : '';
  const fix = remedy.fixedIn ? `fixed in ${remedy.fixedIn}` : 'no fixed version yet';
  return `${found.name}@${found.version} ${advisory}${summary}; ${fix}`;
}

export const plugin: Plugin = {
  name: '@tolva/plugin-checks-vulnerabilities',
  modules: [vulnerabilities],
};

export default plugin;
