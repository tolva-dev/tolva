import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PackageLookup } from './prebuilt.ts';

/**
 * The packages installed next to tolva: resolved from tolva's own location, as Node.js resolves its
 * dependencies, so never from the checkout under review.
 */
export function installedPackages(): PackageLookup {
  const resolver = createRequire(import.meta.url);
  return {
    locate: (name) => {
      try {
        return dirname(resolver.resolve(`${name}/package.json`));
      } catch {
        return undefined;
      }
    },
    platform: platformKey(process.platform, process.arch, usesGlibc()),
    wasi: { command: process.execPath, prefix: ['--no-warnings', wasiRunner(import.meta.url)] },
  };
}

/** `<platform>-<arch>`, with the C library on Linux: `linux-x64-gnu`, `darwin-arm64`. */
export function platformKey(platform: string, arch: string, glibc: boolean): string {
  const key = `${platform}-${arch}`;
  return platform === 'linux' ? `${key}-${glibc ? 'gnu' : 'musl'}` : key;
}

/** The WASI runner next to this module: the source in a checkout, the bundled file in `dist`. */
export function wasiRunner(moduleUrl: string): string {
  const extension = moduleUrl.endsWith('.ts') ? 'ts' : 'js';
  return fileURLToPath(new URL(`./wasi-run.${extension}`, moduleUrl));
}

function usesGlibc(): boolean {
  const report = process.report.getReport() as { header?: { glibcVersionRuntime?: string } };
  return report.header?.glibcVersionRuntime !== undefined;
}
