import type { FixCommand, PackageManagerCommands } from '@tolva/plugin';

/**
 * Pins a module with `go get` and tidies go.mod and go.sum; syncs with `go mod tidy`. Go module
 * commands only download and read modules, they never build or run code, so no repository code
 * runs; a toolchain go.mod asks for comes from the module proxy, checked against the checksum
 * database. The standard library (`stdlib`, `toolchain`) is no module and is left to a report.
 */
export const goCommands: PackageManagerCommands = {
  packageManager: 'gomod',
  tool: 'go',
  update: ({ name, to, directory }) =>
    isModule(name)
      ? [go(directory, ['get', `${name}@${goVersion(to)}`]), go(directory, ['mod', 'tidy'])]
      : [],
  syncLockfile: () => [go('', ['mod', 'tidy'])],
};

function go(directory: string, args: string[]): FixCommand {
  return { command: 'go', args: [...(directory ? ['-C', directory] : []), ...args] };
}

/** Downloadable module paths start with a host name, which has a dot. */
function isModule(name: string): boolean {
  return name.split('/')[0]?.includes('.') ?? false;
}

function goVersion(version: string): string {
  return version.startsWith('v') ? version : `v${version}`;
}
