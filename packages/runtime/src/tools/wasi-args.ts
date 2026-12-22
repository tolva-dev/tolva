import { dirname, sep } from 'node:path';

/** What the WASI runner runs: the module, its arguments, and the host directories it may read. */
export interface WasiRun {
  module: string;
  args: string[];
  dirs: string[];
}

/**
 * `[--dir <path>]... <module.wasm> [args]`; without `--dir`, the parent of `cwd`, which for a tool
 * run is the scratch directory holding the checkout, the output, and the input.
 */
export function parseWasiArgs(argv: readonly string[], cwd: string): WasiRun | undefined {
  const flags = argv.findIndex((arg, index) => arg !== '--dir' && argv[index - 1] !== '--dir');
  if (flags < 0) return undefined;
  const dirs = argv.slice(0, flags).filter((_, index) => index % 2 === 1);
  const [module, ...args] = argv.slice(flags);
  if (module === undefined) return undefined;
  return { module, args, dirs: dirs.length > 0 ? dirs : [dirname(cwd)] };
}

/** The path a host directory has inside the module: the same on POSIX, `/c/Users/…` on Windows. */
export function guestPath(host: string, separator: string = sep): string {
  if (separator === '/') return host;
  return `/${host.replace(/^([A-Za-z]):/, '$1').replaceAll(separator, '/')}`;
}

/** The arguments with each path under a preopened directory rewritten to its guest path. */
export function guestArgs(
  args: readonly string[],
  dirs: readonly string[],
  separator: string = sep,
) {
  return args.map((arg) => {
    const dir = dirs.find((each) => arg === each || arg.startsWith(`${each}${separator}`));
    return dir === undefined
      ? arg
      : guestPath(dir, separator) + toPosix(arg.slice(dir.length), separator);
  });
}

function toPosix(path: string, separator: string): string {
  return separator === '/' ? path : path.replaceAll(separator, '/');
}
