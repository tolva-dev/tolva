import type { GraphCycle, GraphFile } from './graph.ts';

/** A graph file importing `imports`, with the counts the engine would report left at zero. */
export function graphFile(path: string, imports: string[] = [], exportedCount = 0): GraphFile {
  return {
    path,
    language: 'typescript',
    fanIn: 0,
    fanOut: imports.length,
    instability: 0,
    imports,
    external: [],
    unresolved: 0,
    exportedCount,
    exported: [],
  };
}

export function cycle(id: string, members: string[]): GraphCycle {
  return { id, size: members.length, members };
}

/** The engine's graph report around `files` and `cycles`. */
export function graphReport(files: GraphFile[], cycles: GraphCycle[] = []): string {
  return JSON.stringify({ schema: 1, files, directories: [], cycles, external: [], totals: {} });
}
