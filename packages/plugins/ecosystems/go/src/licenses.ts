import {
  ciScript,
  jsonOf,
  reportArtifacts,
  spdxOfLicenseText,
  type LicenseListing,
  type ReportFormat,
  type SbomComponent,
} from '@tolva/plugin';

const listingPath = 'reports/licenses.json';
const modulesPath = 'reports/go-modules.json';
const licenseFiles = String.raw`\( -iname 'licen[cs]e*' -o -iname 'copying*' -o -iname 'unlicense*' \)`;

/** The modules `go mod download -json` reports, with the license files at the top of each. */
export const goModuleLicenses: ReportFormat<SbomComponent> = {
  id: 'go-module-licenses',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => isListing(jsonOf(text)),
  parse: (text) => componentsOf(jsonOf(text) as Listing),
};

/**
 * syft reads Go projects from `go.mod`, which has no licenses, and `go-licenses` loads packages
 * through `go list`, which may run cgo. `go mod download` only fetches and unpacks the required
 * modules; jq copies the license files at each module's root into the listing, and tolva recognizes
 * their texts.
 */
export function licenseListing(): LicenseListing {
  return {
    steps: ciScript('License listing of the required modules, for the SBOM', [
      'mkdir -p reports',
      `go mod download -json > ${modulesPath}`,
      `jq -r 'select(.Dir and (.Error | not)) | .Dir' ${modulesPath} | while read -r dir; do`,
      `  find "$dir" -maxdepth 1 -type f ${licenseFiles} -exec jq -Rs '{File: input_filename, Text: .}' {} \\;`,
      'done > reports/go-license-files.json',
      `jq -s '{modules: map(select(.Path)), licenseFiles: map(select(.File))}' ${modulesPath} reports/go-license-files.json > ${listingPath}`,
    ]),
    path: listingPath,
  };
}

interface Module {
  Path: string;
  Version: string;
  /** The unpacked module in the module cache; absent when the download failed. */
  Dir?: string;
  Error?: string;
}

interface LicenseFile {
  File: string;
  Text: string;
}

interface Listing {
  modules: Module[];
  licenseFiles: LicenseFile[];
}

function componentsOf({ modules, licenseFiles }: Listing): SbomComponent[] {
  return modules
    .filter((module) => module.Dir && !module.Error)
    .map((module) => ({
      name: module.Path,
      version: module.Version,
      purl: `pkg:golang/${module.Path}@${module.Version}`,
      licenses: licensesOf(licenseFiles.filter((file) => directoryOf(file.File) === module.Dir)),
    }));
}

/** Every file's license, joined with AND; none when a file holds a text tolva does not recognize. */
function licensesOf(files: LicenseFile[]): string[] {
  const ids = files.map((file) => spdxOfLicenseText(file.Text));
  if (ids.length === 0 || !ids.every((id): id is string => id !== undefined)) return [];
  return [[...new Set(ids.flatMap((id) => id.split(' AND ')))].join(' AND ')];
}

function directoryOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}

function isListing(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { modules, licenseFiles } = value as Partial<Listing>;
  return Array.isArray(modules) && Array.isArray(licenseFiles);
}
