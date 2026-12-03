import type { MetricKind, Rule, RuleInput } from '@tolva/core';
import { moduleGraph, productGraph, type ModuleGraph } from './graph.ts';
import { averageInstability } from './instability.ts';

export const cycleCount = graphValue({
  id: 'graph/cycles',
  summary: 'Import cycles among non-test, non-generated sources (raw value)',
  unit: 'cycles',
  of: (graph) => graph.cycles.length,
});

export const maxFanOut = graphValue({
  id: 'graph/max-fan-out',
  summary: 'The most sources one non-test, non-generated source imports (raw value)',
  unit: 'files',
  of: (graph) => Math.max(0, ...graph.files.map((file) => file.imports.length)),
});

export const avgInstability = graphValue({
  id: 'graph/avg-instability',
  summary:
    'The mean instability, outgoing over all imports across its border, of directories of non-test, non-generated sources (raw value)',
  unit: 'ratio',
  of: (graph) => averageInstability(graph.files),
});

export const exportedCount = graphValue({
  id: 'api/exported-count',
  summary:
    'Exported functions of non-test, non-generated sources: the public API surface (raw value)',
  unit: 'functions',
  kind: 'size',
  of: (graph) => graph.files.reduce((total, file) => total + file.exportedCount, 0),
});

export interface GraphValueSpec {
  id: string;
  summary: string;
  unit: string;
  kind?: MetricKind;
  of(graph: ModuleGraph): number | undefined;
}

/** An informational value over the import graph of product sources, lower is better; no signals. */
export function graphValue({ id, summary, unit, kind, of }: GraphValueSpec): Rule {
  const value = (input: RuleInput) => {
    const graph = productGraph(input);
    return graph && of(graph);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [moduleGraph.id],
    detect: () => [],
    metric: { direction: 'down', unit, value, informational: true, ...(kind && { kind }) },
  };
}
