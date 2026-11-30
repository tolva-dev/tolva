import type { Provider, Severity, ToolRequirement } from '@tolva/plugin';
import { compareVersions } from './versions.ts';

/** One known vulnerability of one locked package; aliases of one advisory are merged. */
export interface Vulnerability {
  /** The lockfile, relative to the repository root. */
  lockfile: string;
  /** The OSV ecosystem, such as `npm` or `crates.io`. */
  ecosystem: string;
  name: string;
  version: string;
  /** The advisory id the signal is keyed by: the first of the merged OSV ids. */
  id: string;
  /** Every other id of the advisory: CVE, GHSA, RUSTSEC, ... */
  aliases: string[];
  summary: string;
  severity: Severity;
  /** The highest CVSS base score, when the advisory has one. */
  cvss?: number;
  /** Versions that fix it, ascending. */
  fixed: string[];
}

export const osvScannerTool: ToolRequirement = {
  name: 'osv-scanner',
  version: '2.7.1',
  releases: { registry: 'github', name: 'google/osv-scanner' },
  launcher: 'binary',
  run: [
    'scan',
    'source',
    '--format=json',
    '--recursive',
    '--allow-no-lockfiles',
    '--no-call-analysis=all',
    '--verbosity=error',
    '{root}',
  ],
  /** New advisories apply to unchanged lockfiles, so a cached scan is reused for a day at most. */
  cacheTtlMs: 24 * 60 * 60_000,
};

/** Known vulnerabilities of the packages in every lockfile of the commit, from OSV-Scanner. */
export const osvScanner: Provider<Vulnerability[]> = {
  id: 'osv-scanner',
  run: async ({ tools }) => {
    const output = await tools.run(osvScannerTool);
    if (output.exitCode > 1) throw new Error(`osv-scanner exited with ${output.exitCode}`);
    return parseOsvJson(output.stdout);
  },
};

/** The vulnerabilities in `osv-scanner --format=json` output. */
export function parseOsvJson(text: string): Vulnerability[] {
  const report = JSON.parse(text) as OsvReport;
  return (report.results ?? []).flatMap((result) =>
    (result.packages ?? []).flatMap((entry) =>
      (entry.groups ?? []).map((group) => vulnerabilityOf(result.source.path, entry, group)),
    ),
  );
}

function vulnerabilityOf(lockfile: string, entry: OsvPackage, group: OsvGroup): Vulnerability {
  const records = (entry.vulnerabilities ?? []).filter((record) => group.ids.includes(record.id));
  const ids = group.ids.toSorted();
  const cvss = Number.parseFloat(group.max_severity ?? '');
  const { name, version, ecosystem } = entry.package;
  return {
    lockfile,
    ecosystem,
    name,
    version,
    id: ids[0] ?? '',
    aliases: [...new Set([...ids, ...(group.aliases ?? [])])].filter((id) => id !== ids[0]),
    summary: records.map((record) => record.summary ?? '').find(Boolean) ?? '',
    severity: Number.isNaN(cvss) ? labelledSeverity(records) : scoreSeverity(cvss),
    ...(!Number.isNaN(cvss) && { cvss }),
    fixed: fixedVersions(records, name),
  };
}

/** CVSS bands: 7.0 and above high, 4.0 and above medium. */
export function scoreSeverity(score: number): Severity {
  if (score >= 7) return 'high';
  return score >= 4 ? 'medium' : 'low';
}

const labels: Record<string, Severity> = {
  CRITICAL: 'high',
  HIGH: 'high',
  MODERATE: 'medium',
  MEDIUM: 'medium',
  LOW: 'low',
};
const ranks: Severity[] = ['low', 'medium', 'high'];

/** The highest severity the advisory databases label it with, medium when none does. */
function labelledSeverity(records: OsvRecord[]): Severity {
  const found = records.flatMap((record) => {
    const label = labels[record.database_specific?.severity?.toUpperCase() ?? ''];
    return label ? [ranks.indexOf(label)] : [];
  });
  return found.length === 0 ? 'medium' : (ranks[Math.max(...found)] ?? 'medium');
}

function fixedVersions(records: OsvRecord[], name: string): string[] {
  const fixed = records
    .flatMap((record) => record.affected ?? [])
    .filter((affected) => affected.package?.name === name)
    .flatMap((affected) => affected.ranges ?? [])
    .flatMap((range) => range.events ?? [])
    .flatMap((event) => (event.fixed ? [event.fixed] : []));
  return [...new Set(fixed)].toSorted(compareVersions);
}

interface OsvReport {
  results?: { source: { path: string }; packages?: OsvPackage[] }[];
}

interface OsvPackage {
  package: { name: string; version: string; ecosystem: string };
  groups?: OsvGroup[];
  vulnerabilities?: OsvRecord[];
}

interface OsvGroup {
  ids: string[];
  aliases?: string[];
  max_severity?: string;
}

interface OsvRecord {
  id: string;
  summary?: string;
  database_specific?: { severity?: string };
  affected?: {
    package?: { name: string };
    ranges?: { events?: { fixed?: string }[] }[];
  }[];
}
