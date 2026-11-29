import type { Ecosystem, FileSystem, LinterSpec, Provider } from '@tolva/core';
import { spdxOf } from './license-text.ts';

export interface PackageManifest {
  path: string;
  text: string;
  manifest: Record<string, unknown>;
}

export interface ManifestFiles {
  packages: PackageManifest[];
  rootLicense: string | undefined;
  /** Base names of linter configuration files anywhere in the repository. */
  linterFiles: string[];
  /** Languages whose linter settings live inside another file, as `[tool.ruff]` in pyproject.toml. */
  inlineLinters: string[];
}

const licenseFiles = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];

export const manifestFiles: Provider<ManifestFiles> = {
  id: 'manifest-files',
  async run({ fs, ecosystems }) {
    const paths = await fs.glob('**/package.json');
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    const licenses = await Promise.all(licenseFiles.map((path) => fs.read(path)));
    const license = licenses.find((text) => text !== undefined);
    return {
      packages: paths.flatMap((path, index) => parsed(path, texts[index] ?? '')),
      rootLicense: license === undefined ? undefined : spdxOf(license),
      linterFiles: await linterFiles(fs, lintersOf(ecosystems)),
      inlineLinters: await inlineLinters(fs, lintersOf(ecosystems)),
    };
  },
};

/** Every linter the ecosystems declare, in load order. */
export function lintersOf(ecosystems: readonly Ecosystem[]): LinterSpec[] {
  return ecosystems.flatMap((ecosystem) => ecosystem.linters ?? []);
}

async function linterFiles(fs: FileSystem, linters: LinterSpec[]): Promise<string[]> {
  const configs = linters.flatMap((linter) => linter.configs);
  if (configs.length === 0) return [];
  const paths = await fs.glob(`**/{${configs.join(',')}}`);
  return paths.map((path) => path.split('/').at(-1) ?? path);
}

async function inlineLinters(fs: FileSystem, linters: LinterSpec[]): Promise<string[]> {
  const inline = await Promise.all(linters.map((linter) => linter.inline?.(fs) ?? false));
  return linters.filter((_, index) => inline[index]).map((linter) => linter.language);
}

function parsed(path: string, text: string): PackageManifest[] {
  try {
    const manifest: unknown = JSON.parse(text);
    return typeof manifest === 'object' && manifest !== null
      ? [{ path, text, manifest: manifest as Record<string, unknown> }]
      : [];
  } catch {
    return [];
  }
}
