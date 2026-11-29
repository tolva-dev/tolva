import type { Provider } from '@tolva/core';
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
  /** pyproject.toml and setup.cfg, where Python linters also keep their settings. */
  pythonConfig: string;
}

const licenseFiles = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];
const linterPattern =
  '**/{eslint.config.*,.eslintrc*,biome.json,biome.jsonc,.oxlintrc.json,deno.json,.rubocop.yml,.standard.yml,ruff.toml,.ruff.toml,.flake8,.pylintrc,.golangci.*}';

export const manifestFiles: Provider<ManifestFiles> = {
  id: 'manifest-files',
  async run({ fs }) {
    const paths = await fs.glob('**/package.json');
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    const licenses = await Promise.all(licenseFiles.map((path) => fs.read(path)));
    const license = licenses.find((text) => text !== undefined);
    return {
      packages: paths.flatMap((path, index) => parsed(path, texts[index] ?? '')),
      rootLicense: license === undefined ? undefined : spdxOf(license),
      linterFiles: (await fs.glob(linterPattern)).map((path) => path.split('/').at(-1) ?? path),
      pythonConfig: `${(await fs.read('pyproject.toml')) ?? ''}\n${(await fs.read('setup.cfg')) ?? ''}`,
    };
  },
};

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
