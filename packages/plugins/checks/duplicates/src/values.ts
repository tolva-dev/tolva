import { outputIfRan, type MetricKind, type Rule, type RuleInput } from '@tolva/plugin';
import type { Clone } from './clone.ts';
import { engineDuplicates } from './engine.ts';
import { isProduct, reviewedClones } from './reviewed.ts';

export const duplicatedLines = valueRule({
  id: 'duplicates/lines',
  summary: 'Lines of non-test, non-generated sources inside a duplicated block (raw value)',
  unit: 'lines',
  kind: 'size',
  of: ({ duplicated }) => duplicated,
});

export const duplicatedRatio = valueRule({
  id: 'duplicates/ratio',
  summary:
    'Share of the lines of non-test, non-generated sources inside a duplicated block (raw value)',
  unit: '%',
  of: ({ duplicated, lines }) =>
    lines === 0 ? 0 : Math.round((duplicated * 10_000) / lines) / 100,
});

interface Duplication {
  duplicated: number;
  lines: number;
}

interface ValueSpec {
  id: string;
  summary: string;
  unit: string;
  kind?: MetricKind;
  of(duplication: Duplication): number;
}

/** An informational value metric over the engine's clones; it has no signals. */
function valueRule({ id, summary, unit, kind, of }: ValueSpec): Rule {
  const value = (input: RuleInput) => {
    const duplication = productDuplication(input);
    return duplication && of(duplication);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [engineDuplicates.id],
    detect: () => [],
    metric: { direction: 'down', unit, value, informational: true, ...(kind && { kind }) },
  };
}

/** Lines of the product files the engine compared, and those inside a reviewed clone. */
function productDuplication(input: RuleInput): Duplication | undefined {
  const engine = outputIfRan(input, engineDuplicates);
  if (!engine) return undefined;
  const files = engine.files.filter((file) => isProduct(file.path, input));
  const rows = coveredRows(reviewedClones(input));
  return {
    duplicated: sum(files.map((file) => rows.get(file.path)?.size ?? 0)),
    lines: sum(files.map((file) => file.lines)),
  };
}

function coveredRows(clones: Clone[]): Map<string, Set<number>> {
  const rows = new Map<string, Set<number>>();
  clones
    .flatMap((clone) => [clone.first, clone.second])
    .forEach((side) => {
      const covered = rows.get(side.path) ?? new Set<number>();
      for (let line = side.startLine; line <= side.endLine; line += 1) covered.add(line);
      rows.set(side.path, covered);
    });
  return rows;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
