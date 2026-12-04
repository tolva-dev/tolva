import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { manifestFile, type ArtifactRecord, type BundleManifest } from '@tolva/core';
import { CliError } from '../../../runtime/cli/errors.ts';

/** Artifacts by name, each its files by path relative to `<name>/`. */
export type BundleArtifacts = ReadonlyMap<string, ReadonlyMap<string, string>>;

/** Writes the bundle into `out`, replacing an earlier bundle there but never other files. */
export async function writeBundle(
  out: string,
  manifest: Omit<BundleManifest, 'artifacts'>,
  artifacts: BundleArtifacts,
): Promise<BundleManifest> {
  await clear(out);
  const files = [...artifacts].flatMap(([name, entries]) =>
    [...entries].map(([path, text]) => ({ name, path, text })),
  );
  await Promise.all(files.map((file) => writeIn(join(out, file.name, file.path), file.text)));
  const full = { ...manifest, artifacts: digests(artifacts) };
  await writeIn(join(out, manifestFile), `${JSON.stringify(full, null, 2)}\n`);
  return full;
}

function digests(artifacts: BundleArtifacts): ArtifactRecord[] {
  return [...artifacts].map(([name, entries]) => ({
    name,
    files: [...entries]
      .map(([path, text]) => ({ path, sha256: createHash('sha256').update(text).digest('hex') }))
      .toSorted((a, b) => a.path.localeCompare(b.path)),
  }));
}

async function clear(out: string): Promise<void> {
  const entries: string[] = await readdir(out).catch(() => []);
  if (entries.length > 0 && !entries.includes(manifestFile))
    throw new CliError(`${out} is not empty and holds no earlier bundle; pick another --out`);
  await rm(out, { recursive: true, force: true });
}

async function writeIn(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}
