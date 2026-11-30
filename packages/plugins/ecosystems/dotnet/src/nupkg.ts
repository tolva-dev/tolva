import { installTimeFinding, unzip, type UpstreamFinding } from '@tolva/plugin';

const packagingNoise = [/^\.signature\.p7s$/, /^package\/services\/metadata\/core-properties\//];
const buildTime: { pattern: RegExp; title: string; reasoning: string }[] = [
  {
    pattern: /^build(Transitive|Multitargeting)?\/.*\.(props|targets)$/i,
    title: 'Adds MSBuild props or targets',
    reasoning:
      'NuGet imports build/ props and targets into every project that references the package, so their tasks run at build time with the rights of whoever builds. Confirm the new build logic is expected.',
  },
  {
    pattern: /^tools\/.*\.ps1$/i,
    title: 'Adds a PowerShell script NuGet runs',
    reasoning:
      'Visual Studio runs init.ps1 and install.ps1 from tools/ when the package is installed. A new script is a supply-chain vector; confirm it is expected.',
  },
  {
    pattern: /^analyzers\/.*\.dll$/i,
    title: 'Adds an analyzer or source generator',
    reasoning:
      'Analyzers and source generators run inside the compiler on every build of a referencing project. A new one is code that runs at build time; confirm it is expected.',
  },
];

/** The files of a `.nupkg` (a zip) without signing noise and the IntelliSense XML beside each assembly. */
export function packageFiles(nupkg: Uint8Array): Map<string, Uint8Array> {
  const files = unzip(nupkg);
  const kept = [...files].filter(
    ([path]) => !packagingNoise.some((noise) => noise.test(path)) && !assemblyDocs(path, files),
  );
  return new Map(kept);
}

/** Findings for added files that run when a referencing project is built or the package installed. */
export function buildFindings(name: string, added: string[]): UpstreamFinding[] {
  return added.flatMap((path) =>
    buildTime
      .filter(({ pattern }) => pattern.test(path))
      .map(({ title, reasoning }) => installTimeFinding(name, path, title, reasoning)),
  );
}

function assemblyDocs(path: string, files: ReadonlyMap<string, Uint8Array>): boolean {
  return path.endsWith('.xml') && files.has(path.replace(/\.xml$/, '.dll'));
}
