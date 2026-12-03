import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  manifestFile,
  parseManifest,
  toolArtifact,
  type ArtifactFiles,
  type ArtifactSource,
  type BundleManifest,
} from '@tolva/core';
import { directoryArtifacts } from '../forge/artifacts.ts';
import { entryOutputs, type BundledOutput } from './bundle-entries.ts';

/** A measurement bundle: its manifest, its tool runs by entry path, and its artifacts by name. */
export interface Bundle {
  manifest: BundleManifest;
  outputs: ReadonlyMap<string, BundledOutput>;
  artifacts: ArtifactSource;
}

/** The bundle `tolva measure` wrote to `dir`, or undefined when it holds no manifest this tolva reads. */
export async function readBundleDir(dir: string): Promise<Bundle | undefined> {
  const manifest = parseManifest(
    await readFile(join(dir, manifestFile), 'utf8').catch(() => undefined),
  );
  if (!manifest) return undefined;
  const artifacts = directoryArtifacts(dir);
  const outputs = entryOutputs((await artifacts.get(toolArtifact)) ?? new Map());
  return { manifest, outputs, artifacts };
}

/** The bundle in the files of a `tolva-measure` CI artifact, by path relative to the bundle. */
export function bundleOfFiles(files: ArtifactFiles): Bundle | undefined {
  const manifest = parseManifest(files.get(manifestFile));
  if (!manifest) return undefined;
  const artifacts = nestedArtifacts(files);
  const tools = new Map(
    [...files].flatMap(([path, text]) => {
      const inner = innerPath(path, toolArtifact);
      return inner === undefined ? [] : [[inner, text] as const];
    }),
  );
  return { manifest, outputs: entryOutputs(tools), artifacts };
}

/** The artifacts a bundle's files hold under `<name>/`. */
export function nestedArtifacts(files: ArtifactFiles): ArtifactSource {
  return {
    get: async (name) => {
      const found = [...files].flatMap(([path, text]) => {
        const inner = innerPath(path, name);
        return inner === undefined ? [] : [[inner, text] as const];
      });
      return found.length > 0 ? new Map(found) : undefined;
    },
  };
}

function innerPath(path: string, name: string): string | undefined {
  return path.startsWith(`${name}/`) ? path.slice(name.length + 1) : undefined;
}
