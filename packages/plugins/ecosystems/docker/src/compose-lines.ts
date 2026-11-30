import type { ChangedLines, DependencyUpdate } from '@tolva/plugin';
import { parseImage, versionOf } from './image.ts';

const imageLine = /^image:\s*["']?([^\s"'#]+)["']?\s*(?:#.*)?$/;

/** Compose files: `compose.yaml`, `docker-compose.yml`, and suffixed ones such as `compose.prod.yml`. */
export const composeFile = /(^|\/)(docker-)?compose(\.[^/]+)?\.ya?ml$/;

/**
 * Image bumps in a compose file: `image:` lines whose image keeps its name but changes its tag or
 * digest. Images that interpolate a variable are skipped.
 */
export function composeImageUpdates({ path, removed, added }: ChangedLines): DependencyUpdate[] {
  const before = imagesIn(removed);
  return [...imagesIn(added)].flatMap(([name, to]) => {
    const from = before.get(name);
    return from && from !== to ? [{ ecosystem: 'docker', name, from, to, path }] : [];
  });
}

function imagesIn(lines: string[]): Map<string, string> {
  return new Map(
    lines.flatMap((line) => {
      const image = imageLine.exec(line.trim())?.[1];
      if (!image || image.includes('$')) return [];
      const ref = parseImage(image);
      return [[ref.name, versionOf(ref)] as const];
    }),
  );
}
