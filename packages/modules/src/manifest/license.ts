import { outputOf, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { manifestFiles } from './files.ts';

export const missingManifestLicense: Rule = {
  id: 'manifest/missing-license',
  summary: 'Published package.json files without a license field',
  aspect: 'compatibility',
  severity: 'low',
  uses: [manifestFiles.id],
  detect: (input) => {
    const { packages, rootLicense } = outputOf(input, manifestFiles);
    return packages
      .filter((pkg) => pkg.manifest.private !== true && pkg.manifest.license === undefined)
      .map((pkg) =>
        signalOf(missingManifestLicense, 'manifest', {
          target: { kind: 'file', id: pkg.path },
          location: { path: pkg.path, startLine: 1 },
          message: rootLicense
            ? `No license field; the license file is ${rootLicense}`
            : 'No license field',
          value: { license: rootLicense ?? null },
          key: [pkg.path],
          fixable: rootLicense ? 'deterministic' : 'none',
        }),
      );
  },
  fix: async (signal, { fs }) => {
    const path = signal.location?.path;
    const license = signal.value.license;
    const text = path && (await fs.read(path));
    if (!path || !text || typeof license !== 'string') return [];
    return [{ path, content: withLicense(text, license) }];
  },
};

/** Inserts license after description, version, or name, keeping the file's indent and final newline. */
export function withLicense(text: string, license: string): string {
  const manifest = JSON.parse(text) as Record<string, unknown>;
  const anchor = ['description', 'version', 'name'].find((key) => key in manifest);
  const entries = Object.entries(manifest);
  const at = anchor ? entries.findIndex(([key]) => key === anchor) + 1 : entries.length;
  const updated = Object.fromEntries([
    ...entries.slice(0, at),
    ['license', license],
    ...entries.slice(at),
  ]);
  const indent = /\n([ \t]+)"/.exec(text)?.[1] ?? '  ';
  return `${JSON.stringify(updated, null, indent)}${text.endsWith('\n') ? '\n' : ''}`;
}
