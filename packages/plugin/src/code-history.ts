import { tolvaMetricsPackages, tolvaMetricsVersion } from './code-metrics.ts';
import type { Provider } from './contract.ts';
import type { ToolRequirement } from './tools.ts';

/** `tolva-metrics history`: churn, age, authors, coupling, and hotspots over a window of history. */
export interface CodeHistory {
  /** The commit the window ends at, and its commit time in seconds: the window's anchor. */
  head: string;
  headTime: number;
  days: number;
  since: number;
  /** Non-merge commits in the window, and their distinct authors. */
  commits: number;
  authors: number;
  files: FileHistory[];
  couplings: Coupling[];
  hotspots: Hotspot[];
}

/** One file of the head changed in the window; `path` is relative to the repository root. */
export interface FileHistory {
  path: string;
  commits: number;
  added: number;
  removed: number;
  /** Distinct authors, counted by a hash of their email; no address leaves the engine. */
  authors: number;
  /** The share of the file's commits by its most frequent author, in percent. */
  ownership: number;
  firstCommit: number;
  lastCommit: number;
}

/** Two files the same commits change. */
export interface Coupling {
  paths: [string, string];
  commits: number;
  /** Shared commits over every commit of the window, in percent. */
  support: number;
  /** Shared commits over the commits of the less often changed file, in percent. */
  confidence: number;
}

/** A file both complex at the head and often changed in the window. */
export interface Hotspot {
  /** One-based, 1 the hottest. */
  rank: number;
  path: string;
  /** Cyclomatic complexity summed over its functions. */
  complexity: number;
  commits: number;
  /** Complexity and commits, each over the highest among hotspots, multiplied: 0 to 100. */
  score: number;
}

const schema = 1;

/**
 * The engine's history subcommand: it reads the objects of the repository at the commit, with
 * gitoxide, and runs nothing from it; the window is anchored at the commit's time. It has no
 * WebAssembly build, since gitoxide cannot read objects on WASI.
 */
export const tolvaHistoryTool: ToolRequirement = {
  name: 'tolva-metrics',
  version: tolvaMetricsVersion,
  launcher: 'binary',
  builtFrom: 'crates/tolva-metrics',
  prebuilt: { platforms: tolvaMetricsPackages.platforms },
  feature: 'hotspots (history)',
  run: ['history', '--root', '{repository}', '--rev', '{revision}'],
};

/** The last 180 days of history up to the commit being checked. */
export const codeHistory: Provider<CodeHistory> = {
  id: 'tolva-metrics-history',
  requires: { tools: [tolvaHistoryTool] },
  run: async ({ tools }) => parseCodeHistory((await tools.run(tolvaHistoryTool)).stdout),
};

/** The engine's history report; a schema it does not know is an error, not an empty history. */
export function parseCodeHistory(text: string): CodeHistory {
  const { schema: version, ...report } = JSON.parse(text) as { schema?: unknown } & CodeHistory;
  if (version !== schema)
    throw new Error(`tolva-metrics history schema ${String(version)} is not ${schema}`);
  return report;
}
