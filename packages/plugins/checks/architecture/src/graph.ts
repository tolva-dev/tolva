import { typeOnlyEdges, type TypeOnlyEdges } from './options.ts';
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
  /** Those of them it imports only for type checking (`import type`, `if TYPE_CHECKING:`). */
  typeOnly: string[];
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

/** One class with its CK metrics (Chidamber and Kemerer), as the engine measures them. */
export interface GraphClass {
  path: string;
  name: string;
  line: number;
  superclass: string | null;
  methods: number;
  /** Weighted methods per class: the cyclomatic complexity summed over its methods. */
  wmc: number;
  /** Depth of inheritance: superclasses above it. */
  dit: number;
  /** Number of children: classes of the repository whose superclass it is. */
  noc: number;
  /** Groups its methods fall into, linked where they share a member; 1 is cohesive. */
  lcom4: number;
}

export interface ModuleGraph {
  files: GraphFile[];
  /** By path, then line. */
  classes: GraphClass[];
  /** Through every import. */
  cycles: GraphCycle[];
  /** Through runtime imports alone. */
  runtimeCycles: GraphCycle[];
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
  const cycles = report.cycles ?? [];
  return {
    files: (report.files ?? []).map((file) => ({ ...file, typeOnly: file.typeOnly ?? [] })),
    classes: report.classes ?? [],
    cycles,
    runtimeCycles: report.runtimeCycles ?? cycles,
  };
}

/**
 * The graph among non-test, non-generated files: their imports of each other, their classes, and
 * the cycles made of them alone, through runtime imports unless `modules.architecture.typeOnlyEdges` is `include`;
 * undefined where the engine did not run.
 */
export function productGraph(input: RuleInput): ModuleGraph | undefined {
  const graph = outputIfRan(input, moduleGraph);
  if (!graph) return undefined;
  const product = new Set(
    graph.files
      .map((file) => file.path)
      .filter((path) => !isTestFile(path) && !isGenerated(path, input.ecosystems)),
  );
  const edges = edgesOf(graph, typeOnlyEdges(input.config));
  const kept = (cycle: GraphCycle) => cycle.members.every((path) => product.has(path));
  return {
    files: edges.files
      .filter((file) => product.has(file.path))
      .map((file) => ({ ...file, imports: file.imports.filter((path) => product.has(path)) })),
    classes: graph.classes.filter((each) => product.has(each.path)),
    cycles: edges.cycles.filter(kept),
    runtimeCycles: graph.runtimeCycles.filter(kept),
  };
}

/**
 * The graph as edges count: every import and the cycles through them, or without the imports
 * needed only for type checking and with the cycles through runtime imports alone.
 */
function edgesOf(graph: ModuleGraph, typeOnly: TypeOnlyEdges): ModuleGraph {
  if (typeOnly === 'include') return graph;
  return {
    ...graph,
    files: graph.files.map((file) => ({
      ...file,
      imports: file.imports.filter((path) => !file.typeOnly.includes(path)),
    })),
    cycles: graph.runtimeCycles,
  };
}

const schema = 1;
