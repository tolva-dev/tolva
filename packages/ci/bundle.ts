import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build, type BuildOptions } from 'esbuild';

const banner = [
  '#!/usr/bin/env node',
  "import { createRequire } from 'node:module';",
  'const require = createRequire(import.meta.url);',
].join('\n');

const shared: BuildOptions = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  mainFields: ['module', 'main'],
  minify: true,
};

/** Bundles a command's entry point into one executable file, and the WASI runner next to it. */
export async function bundleCommand(entry: string, outfile: string): Promise<void> {
  await build({ ...shared, entryPoints: [entry], outfile, banner: { js: banner } });
  // The WASI runner starts as its own process, next to the bundle (runtime/tools/packages.ts).
  await build({
    ...shared,
    entryPoints: [wasiRunnerSource()],
    outfile: join(dirname(outfile), 'wasi-run.js'),
  });
}

function wasiRunnerSource(): string {
  return createRequire(import.meta.url).resolve('@tolva/runtime/tools/wasi-run.ts');
}
