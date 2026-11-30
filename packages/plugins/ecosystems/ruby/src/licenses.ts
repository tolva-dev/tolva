import {
  ciScript,
  reportArtifacts,
  type LicenseListing,
  type ReportFormat,
  type SbomComponent,
} from '@tolva/plugin';
import { parseAllDocuments } from 'yaml';

const listingPath = 'reports/licenses.yml';
const specificationTag = '--- !ruby/object:Gem::Specification';

/** The YAML specifications of installed gems, as each `.gem` archive carries them in `metadata.gz`. */
export const gemMetadata: ReportFormat<SbomComponent> = {
  id: 'gem-metadata',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => text.startsWith(specificationTag),
  parse: (text) => parseAllDocuments(text).flatMap((document) => componentOf(document.toJS())),
};

/**
 * syft reads Ruby projects from `Gemfile.lock`, which has no licenses, and an installed gem's
 * `specifications/*.gemspec` is Ruby that only loading it would read. Bundler keeps each gem it
 * installs into setup-ruby's `vendor/bundle` as a `.gem` archive, whose `metadata.gz` holds the same
 * specification as YAML data; tar and gzip copy it out, and nothing loads Ruby or the Gemfile.
 */
export function licenseListing(): LicenseListing {
  return {
    steps: ciScript('License listing of the installed gems, for the SBOM', [
      'mkdir -p reports',
      'for gem in vendor/bundle/ruby/*/cache/*.gem; do',
      '  [ -f "$gem" ] || continue',
      '  tar -xOf "$gem" metadata.gz | gzip -dc',
      `done > ${listingPath}`,
    ]),
    path: listingPath,
  };
}

interface Specification {
  name: string;
  version: { version: string };
  platform?: string;
  /** Licenses the gem may be used under: any one of them. */
  licenses?: string[];
}

function componentOf(value: unknown): SbomComponent[] {
  if (!isSpecification(value)) return [];
  const { name, version, platform, licenses } = value;
  const qualifier = platform && platform !== 'ruby' ? `?platform=${platform}` : '';
  return [
    {
      name,
      version: version.version,
      purl: `pkg:gem/${name}@${version.version}${qualifier}`,
      licenses: (licenses ?? []).filter((license) => typeof license === 'string'),
    },
  ];
}

function isSpecification(value: unknown): value is Specification {
  if (typeof value !== 'object' || value === null) return false;
  const { name, version } = value as Partial<Specification>;
  return typeof name === 'string' && typeof version?.version === 'string';
}
