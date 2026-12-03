import {
  codeHistory,
  parseCodeHistory,
  tolvaHistoryTool,
  type CodeHistory,
  type Hotspot,
} from './code-history.ts';
import type { Ecosystem } from './ecosystem.ts';
import type { MetricKind, Rule, RuleInput } from './contract.ts';
import { outputIfRan } from './helpers.ts';
import { isGenerated, isTestFile } from './source-files.ts';
import type { ToolSource } from './tools.ts';

/** A raw value over the engine's history of non-test, non-generated files. */
export interface HistoryValueSpec {
  id: string;
  summary: string;
  unit: string;
  /** `size` for a value that grows with the code base, such as files changed. */
  kind?: MetricKind;
  /** The value; undefined when the history has nothing to measure. */
  of(history: CodeHistory): number | undefined;
}

/** An informational maintainability value metric over the engine's history; no signals. */
export function historyValueRule(spec: HistoryValueSpec): Rule {
  const value = (input: RuleInput) => {
    const history = outputIfRan(input, codeHistory);
    return history && spec.of(productHistory(history, input.ecosystems));
  };
  const kind = spec.kind && { kind: spec.kind };
  return {
    id: spec.id,
    summary: spec.summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [codeHistory.id],
    detect: () => [],
    metric: { direction: 'down', unit: spec.unit, value, informational: true, ...kind },
  };
}

/** The history without test and generated files; hotspots keep the engine's ranks and scores. */
export function productHistory(
  history: CodeHistory,
  ecosystems: readonly Ecosystem[],
): CodeHistory {
  const product = ({ path }: { path: string }) =>
    !isTestFile(path) && !isGenerated(path, ecosystems);
  return {
    ...history,
    files: history.files.filter(product),
    couplings: history.couplings.filter(({ paths }) => paths.every((path) => product({ path }))),
    hotspots: history.hotspots.filter(product),
  };
}

/**
 * The non-test, non-generated hotspots at the tools' commit, hottest first; empty when the engine
 * is missing or fails, since hotspots only ever break ties.
 */
export async function hotspotsAt(
  tools: ToolSource,
  ecosystems: readonly Ecosystem[] = [],
): Promise<Hotspot[]> {
  if ((await tools.missing(tolvaHistoryTool)) !== undefined) return [];
  return tools
    .run(tolvaHistoryTool)
    .then((output) => productHistory(parseCodeHistory(output.stdout), ecosystems).hotspots)
    .catch(() => []);
}
