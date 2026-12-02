import {
  isGenerated,
  isTestFile,
  outputIfRan,
  tolvaMetricsTool,
  type Provider,
  type RuleInput,
  type ToolRequirement,
} from '@tolva/plugin';

/** One file as a module of the import graph; paths are relative to the repository root. */
export interface GraphFile {
  path: string;
  language: string;
  fanIn: number;
  fanOut: number;
  instability: number;
  /** The files of the repository it imports. */
  imports: string[];
  /** The external packages it imports. */
  external: string[];
  unresolved: number;
  exportedCount: number;
  exported: string[];
}

/** Files that reach each other through imports; `members` are sorted. */
export interface GraphCycle {
  id: string;
  size: number;
  members: string[];
}

export interface ModuleGraph {
  files: GraphFile[];
  cycles: GraphCycle[];
}

/** tolva-metrics' import graph over the checkout. */
export const moduleGraphTool: ToolRequirement = {
  ...tolvaMetricsTool,
  run: ['graph', '--root', '{root}'],
};

/** The import graph from tolva's engine: coupling, cycles, and exported functions per file. */
export const moduleGraph: Provider<ModuleGraph> = {
  id: 'tolva-metrics-graph',
  requires: { tools: [moduleGraphTool] },
  run: async ({ tools }) => parseModuleGraph((await tools.run(moduleGraphTool)).stdout),
};

/** The files and cycles of the engine's graph report; a schema it does not know is an error. */
export function parseModuleGraph(text: string): ModuleGraph {
  const report = JSON.parse(text) as { schema?: unknown } & Partial<ModuleGraph>;
  if (report.schema !== schema)
    throw new Error(`tolva-metrics graph schema ${String(report.schema)} is not ${schema}`);
  return { files: report.files ?? [], cycles: report.cycles ?? [] };
}

/**
 * The graph among non-test, non-generated files: their imports of each other and the cycles made
 * of them alone; undefined where the engine did not run.
 */
export function productGraph(input: RuleInput): ModuleGraph | undefined {
  const graph = outputIfRan(input, moduleGraph);
  if (!graph) return undefined;
  const product = new Set(
    graph.files
      .map((file) => file.path)
      .filter((path) => !isTestFile(path) && !isGenerated(path, input.ecosystems)),
  );
  return {
    files: graph.files
      .filter((file) => product.has(file.path))
      .map((file) => ({ ...file, imports: file.imports.filter((path) => product.has(path)) })),
    cycles: graph.cycles.filter((cycle) => cycle.members.every((path) => product.has(path))),
  };
}

const schema = 1;
