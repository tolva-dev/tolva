import {
  ciRun,
  reportArtifacts,
  type LicenseListing,
  type RepoFacts,
  type ReportFormat,
  type SbomComponent,
} from '@tolva/plugin';

const listingPath = 'reports/licenses.json';

/** `pnpm licenses list --json`: packages grouped by license, read from the installed packages. */
export const pnpmLicenses: ReportFormat<SbomComponent> = {
  id: 'pnpm-licenses',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => isListing(parsed(text)),
  parse: (text) => componentsOf(parsed(text) as Listing),
};

/** syft reads pnpm projects from the lockfile, which has no licenses, so pnpm lists them instead. */
export function licenseListing(facts: RepoFacts): LicenseListing | undefined {
  if (!facts.packageManagers.includes('pnpm')) return undefined;
  return {
    steps: ciRun(
      'License listing of the installed packages, for the SBOM',
      `mkdir -p reports && pnpm licenses list --json --recursive > ${listingPath}`,
    ),
    path: listingPath,
  };
}

/** One entry per package; pnpm 9+ writes `versions`, older releases one `version`. */
interface Entry {
  name: string;
  versions?: string[];
  version?: string;
}

type Listing = Record<string, Entry[]>;

function componentsOf(listing: Listing): SbomComponent[] {
  return Object.entries(listing).flatMap(([license, entries]) =>
    entries.flatMap((entry) =>
      (entry.versions ?? [entry.version ?? '']).map((version) => ({
        name: entry.name,
        version,
        purl: `pkg:npm/${entry.name.replace(/^@/, '%40')}@${version}`,
        licenses: license === 'Unknown' ? [] : [license],
      })),
    ),
  );
}

function isListing(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  if ('bomFormat' in value) return false;
  return Object.values(value).every(
    (entries) =>
      Array.isArray(entries) && entries.every((entry) => typeof entry?.name === 'string'),
  );
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
