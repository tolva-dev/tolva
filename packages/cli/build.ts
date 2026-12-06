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

await build({
  ...shared,
  entryPoints: ['src/main.ts'],
  outfile: 'dist/tolva.js',
  banner: { js: banner },
});

// The WASI runner starts as its own process, next to the bundle (runtime/tools/packages.ts).
await build({
  ...shared,
  entryPoints: ['../runtime/src/tools/wasi-run.ts'],
  outfile: 'dist/wasi-run.js',
});
