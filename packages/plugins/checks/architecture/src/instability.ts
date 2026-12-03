import type { GraphFile } from './graph.ts';

/**
 * The mean over directories with any import across their border of Ce / (Ca + Ce): Ca the files
 * outside importing one inside, Ce the files inside importing one outside. Two decimals; no value
 * without such a directory.
 */
export function averageInstability(files: GraphFile[]): number | undefined {
  const values = [...new Set(files.map((file) => directoryOf(file.path)))]
    .map((directory) => coupling(files, directory))
    .filter(({ afferent, efferent }) => afferent + efferent > 0)
    .map(({ afferent, efferent }) => efferent / (afferent + efferent));
  if (values.length === 0) return undefined;
  return (
    Math.round((values.reduce((total, value) => total + value, 0) * 100) / values.length) / 100
  );
}

function coupling(files: GraphFile[], directory: string) {
  const inside = (path: string) => directoryOf(path) === directory;
  const afferent = files.filter(
    (file) => !inside(file.path) && file.imports.some((path) => inside(path)),
  ).length;
  const efferent = files.filter(
    (file) => inside(file.path) && file.imports.some((path) => !inside(path)),
  ).length;
  return { afferent, efferent };
}

function directoryOf(path: string): string {
  return path.split('/').slice(0, -1).join('/');
}
