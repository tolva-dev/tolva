import {
  ciRun,
  jsonOf,
  reportArtifacts,
  type LicenseListing,
  type RepoFacts,
  type ReportFormat,
  type SbomComponent,
} from '@tolva/plugin';
import { licensesOf, type Metadata } from './license-metadata.ts';

const listingPath = 'reports/licenses.json';

/** `pip inspect`: the core metadata of every distribution installed in the environment. */
export const pipInspect: ReportFormat<SbomComponent> = {
  id: 'pip-inspect',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => isReport(jsonOf(text)),
  parse: (text) => componentsOf(jsonOf(text) as Report),
};

/**
 * syft reads the installed distributions only inside the scanned directory, so the interpreter pip
 * installs into stays unseen and `requirements.txt` has no licenses. `pip inspect` reads each
 * installed `*.dist-info/METADATA` and imports none of the packages; for uv, a pip run by `uvx`
 * inspects the project's `.venv`.
 */
export function licenseListing(facts: RepoFacts): LicenseListing {
  const inspect = facts.packageManagers.includes('uv')
    ? 'uvx pip --python .venv/bin/python inspect'
    : 'python -m pip inspect';
  return {
    steps: ciRun(
      'License listing of the installed distributions, for the SBOM',
      `mkdir -p reports && ${inspect} > ${listingPath}`,
    ),
    path: listingPath,
  };
}

interface Distribution {
  metadata: Metadata & { name: string; version: string };
  /** PEP 610; `dir_info` marks a local directory, the repository's own project. */
  direct_url?: { dir_info?: object };
}

interface Report {
  pip_version: string;
  installed: Distribution[];
}

function componentsOf(report: Report): SbomComponent[] {
  return report.installed
    .filter((each) => !each.direct_url?.dir_info)
    .map(({ metadata }) => ({
      name: metadata.name,
      version: metadata.version,
      purl: `pkg:pypi/${normalized(metadata.name)}@${metadata.version}`,
      licenses: licensesOf(metadata),
    }));
}

/** The PEP 503 name purl uses: lower case, runs of `-_.` as one `-`. */
function normalized(name: string): string {
  return name.toLowerCase().replaceAll(/[-_.]+/g, '-');
}

function isReport(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { pip_version, installed } = value as Partial<Report>;
  return typeof pip_version === 'string' && Array.isArray(installed);
}
