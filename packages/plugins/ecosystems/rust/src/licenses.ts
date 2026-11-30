import {
  ciRun,
  jsonOf,
  reportArtifacts,
  type LicenseListing,
  type ReportFormat,
  type SbomComponent,
} from '@tolva/plugin';

const listingPath = 'reports/licenses.json';

/** `cargo metadata`: every package of the resolved graph with the license its manifest declares. */
export const cargoMetadata: ReportFormat<SbomComponent> = {
  id: 'cargo-metadata',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => isMetadata(jsonOf(text)),
  parse: (text) => componentsOf(jsonOf(text) as Metadata),
};

/**
 * syft reads Cargo projects from `Cargo.lock`, which has no licenses. `cargo metadata` reads the
 * manifests of the locked packages, downloading the ones the build did not need, and compiles or runs
 * nothing: no build script, proc macro, or test.
 */
export function licenseListing(): LicenseListing {
  return {
    steps: ciRun(
      'License listing of the locked packages, for the SBOM',
      `mkdir -p reports && cargo metadata --format-version 1 --locked > ${listingPath}`,
    ),
    path: listingPath,
  };
}

interface Package {
  name: string;
  version: string;
  license: string | null;
  /** Null for workspace members and path dependencies: the repository's own code. */
  source: string | null;
}

interface Metadata {
  packages: Package[];
  workspace_members: string[];
}

function componentsOf(metadata: Metadata): SbomComponent[] {
  return metadata.packages
    .filter((each) => each.source !== null)
    .map((each) => ({
      name: each.name,
      version: each.version,
      purl: `pkg:cargo/${each.name}@${each.version}`,
      licenses: each.license ? [spdxOf(each.license)] : [],
    }));
}

/** Cargo still accepts the deprecated `MIT/Apache-2.0`, which means `MIT OR Apache-2.0`. */
function spdxOf(license: string): string {
  return license.replaceAll(/\s*\/\s*/g, ' OR ');
}

function isMetadata(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { packages, workspace_members } = value as Partial<Metadata>;
  return Array.isArray(packages) && Array.isArray(workspace_members);
}
