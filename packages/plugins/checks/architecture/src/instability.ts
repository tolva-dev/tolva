import type { GraphFile } from './graph.ts';

interface Coupling {
  afferent: number;
  efferent: number;
}

/**
 * The mean over directories with any import across their border of Ce / (Ca + Ce): Ca the files
 * outside importing one inside, Ce the files inside importing one outside. Two decimals; no value
 * without such a directory.
 */
export function averageInstability(files: GraphFile[]): number | undefined {
  const couplings = couplingByDirectory(files);
  const values = [...new Set(files.map((file) => directoryOf(file.path)))]
    .map((directory) => couplings.get(directory) ?? { afferent: 0, efferent: 0 })
    .filter(({ afferent, efferent }) => afferent + efferent > 0)
    .map(({ afferent, efferent }) => efferent / (afferent + efferent));
  if (values.length === 0) return undefined;
  return (
    Math.round((values.reduce((total, value) => total + value, 0) * 100) / values.length) / 100
  );
}

/** Ca and Ce of every directory in one pass: each file counts once per directory it reaches. */
function couplingByDirectory(files: GraphFile[]): Map<string, Coupling> {
  const couplings = new Map<string, Coupling>();
  const of = (directory: string) => {
    const coupling = couplings.get(directory) ?? { afferent: 0, efferent: 0 };
    couplings.set(directory, coupling);
    return coupling;
  };
  files.forEach((file) => {
    const own = directoryOf(file.path);
    const outside = new Set(file.imports.map(directoryOf).filter((directory) => directory !== own));
    if (outside.size > 0) of(own).efferent += 1;
    outside.forEach((directory) => (of(directory).afferent += 1));
  });
  return couplings;
}

function directoryOf(path: string): string {
  return path.split('/').slice(0, -1).join('/');
}
