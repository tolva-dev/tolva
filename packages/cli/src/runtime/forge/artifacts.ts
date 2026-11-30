import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { noArtifacts, type ArtifactSource } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';

export function directoryArtifacts(root: string): ArtifactSource {
  return {
    async get(name) {
      const directory = join(root, name);
      const entries = await readdir(directory, { recursive: true, withFileTypes: true }).catch(
        () => undefined,
      );
      if (!entries) return undefined;
      const files = entries
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name));
      const contents = await Promise.all(files.map((file) => readFile(file, 'utf8')));
      return new Map(
        files.map((file, index) => [relative(directory, file), contents[index] ?? '']),
      );
    },
  };
}

export function artifactsFrom(cwd: string, option: unknown): ArtifactSource {
  return typeof option === 'string' ? directoryArtifacts(resolve(cwd, option)) : noArtifacts;
}

export function forgeArtifacts(forge: ForgeView, sha: string): ArtifactSource {
  const cache = new Map<string, Promise<Map<string, string> | undefined>>();
  return {
    get: (name) => {
      if (!cache.has(name))
        cache.set(
          name,
          forge.artifact(sha, name).catch(() => undefined),
        );
      return cache.get(name) as Promise<Map<string, string> | undefined>;
    },
  };
}
