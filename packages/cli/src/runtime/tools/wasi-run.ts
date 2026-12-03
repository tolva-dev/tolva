import { readFile } from 'node:fs/promises';
import { WASI } from 'node:wasi';
import { guestArgs, guestPath, parseWasiArgs, type WasiRun } from './wasi-args.ts';

/**
 * Runs a `wasm32-wasip1` command as its own process, as tolva runs a tool's WebAssembly build:
 * `node wasi-run.ts [--dir <path>]... <module.wasm> [args]`. The module sees only those directories,
 * no environment variables, and no network; its exit code is this process's.
 */
const run = parseWasiArgs(process.argv.slice(2), process.cwd());
if (run === undefined) {
  process.stderr.write('usage: wasi-run [--dir <path>]... <module.wasm> [args]\n');
  process.exitCode = 2;
} else {
  process.exitCode = await start(run);
}

async function start({ module, args, dirs }: WasiRun): Promise<number> {
  const wasi = new WASI({
    version: 'preview1',
    args: [module, ...guestArgs(args, dirs)],
    env: {},
    preopens: Object.fromEntries(dirs.map((dir) => [guestPath(dir), dir])),
    returnOnExit: true,
  });
  const compiled = await WebAssembly.compile(await readFile(module));
  const imports = wasi.getImportObject() as WebAssembly.Imports;
  const instance = await WebAssembly.instantiate(compiled, imports);
  return wasi.start(instance);
}
