import type { Provider } from '@tolva/plugin';
import { spdxOf } from './license-text.ts';

export interface PackageManifest {
  path: string;
  text: string;
  manifest: Record<string, unknown>;
}

export interface PackageManifests {
  packages: PackageManifest[];
  /** The SPDX id of the root license file, when tolva recognizes it. */
  rootLicense: string | undefined;
}

const licenseFiles = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];

/** Every package.json that parses, with the root license file they may declare. */
export const packageManifests: Provider<PackageManifests> = {
  id: 'package-manifests',
  async run({ fs }) {
    const paths = await fs.glob('**/package.json');
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    const licenses = await Promise.all(licenseFiles.map((path) => fs.read(path)));
    const license = licenses.find((text) => text !== undefined);
    return {
      packages: paths.flatMap((path, index) => parsed(path, texts[index] ?? '')),
      rootLicense: license === undefined ? undefined : spdxOf(license),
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
