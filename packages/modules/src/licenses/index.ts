import {
  outputOf,
  signalOf,
  type Module,
  type Provider,
  type Rule,
  type Signal,
} from '@tolva/core';
import { parseCycloneDx, type Component } from './cyclonedx.ts';

export const sbomArtifact = 'tolva-sbom';

/** Permissive licenses that put no conditions on the project beyond attribution. */
export const defaultAllowed = [
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'Apache-2.0',
  'Unlicense',
  'CC0-1.0',
  'Zlib',
  'BlueOak-1.0.0',
  'Python-2.0',
  'CC-BY-4.0',
];

export const sbomComponents: Provider<Component[]> = {
  id: 'sbom-components',
  async run({ artifacts }) {
    const files = (await artifacts.get(sbomArtifact)) ?? new Map<string, string>();
    return [...files.values()].flatMap((text) => {
      try {
        return parseCycloneDx(text);
      } catch {
        return [];
      }
    });
  },
};

export const disallowedLicense: Rule = {
  id: 'licenses/not-allowed',
  summary:
    'Dependencies whose license is outside modules.licenses.allow (permissive licenses by default)',
  aspect: 'compatibility',
  severity: 'medium',
  uses: [sbomComponents.id],
  detect: (input) => {
    const allowed = new Set(allowList(input.config));
    return withLicenses(outputOf(input, sbomComponents))
      .filter((component) => !component.licenses.some((license) => permitted(license, allowed)))
      .map((component) =>
        signal(
          disallowedLicense,
          component,
          `${component.name}@${component.version} is ${component.licenses.join(' / ')}`,
        ),
      );
  },
};

export const unknownLicense: Rule = {
  id: 'licenses/unknown',
  summary: 'Dependencies the SBOM gives no license for, or an SBOM without license data',
  aspect: 'compatibility',
  severity: 'low',
  uses: [sbomComponents.id],
  edits: ['.github/workflows/*'],
  detect: (input) => {
    const components = outputOf(input, sbomComponents);
    const known = withLicenses(components).length;
    if (components.length > 0 && known * 2 < components.length) {
      const target = { kind: 'artifact', id: sbomArtifact };
      const message = `The SBOM has license data for ${known} of ${components.length} dependencies; generate it from installed packages`;
      return [
        signalOf(unknownLicense, 'licenses', {
          target,
          location: null,
          message,
          key: [],
          fixable: 'agent',
        }),
      ];
    }
    return components
      .filter((component) => component.licenses.length === 0)
      .map((component) =>
        signal(
          unknownLicense,
          component,
          `${component.name}@${component.version} has no known license`,
        ),
      );
  },
  brief:
    'Make the CI job that uploads the tolva-sbom artifact generate it from installed packages, so the scanner can read each package’s license: run it after the install step, and for package managers whose lockfile carries no licenses (pnpm, Cargo), point the scanner at the installed packages or use a scanner that resolves licenses from the registry.',
};

export const licenses: Module = {
  id: 'licenses',
  summary: 'Dependency licenses from the tolva-sbom CycloneDX artifact against an allow list',
  appliesTo: () => true,
  requires: { artifacts: [sbomArtifact] },
  providers: [sbomComponents],
  rules: [disallowedLicense, unknownLicense],
};

function withLicenses(components: Component[]): Component[] {
  return components.filter((component) => component.licenses.length > 0);
}

/** An expression is permitted when one side of an OR, or every part of an AND, is allowed. */
function permitted(expression: string, allowed: Set<string>): boolean {
  const clean = expression.replaceAll(/[()]/g, ' ');
  if (clean.includes(' OR ')) return clean.split(' OR ').some((part) => permitted(part, allowed));
  return clean.split(' AND ').every((part) => allowed.has(part.trim()));
}

function allowList(config: unknown): string[] {
  const allow = (config as { allow?: unknown } | undefined)?.allow;
  return Array.isArray(allow)
    ? allow.filter((each): each is string => typeof each === 'string')
    : defaultAllowed;
}

function signal(rule: Rule, component: Component, message: string): Signal {
  return signalOf(rule, 'licenses', {
    target: { kind: 'package', id: component.purl ?? component.name },
    location: null,
    message,
    value: { name: component.name, version: component.version, licenses: component.licenses },
    key: [component.purl ?? component.name],
    fixable: 'none',
  });
}
