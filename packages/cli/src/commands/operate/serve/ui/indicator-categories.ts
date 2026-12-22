import type { IndicatorSeries } from '../../indicators/series.ts';

export interface Category {
  id: string;
  label: string;
}

export interface CategoryGroup {
  category: Category;
  series: IndicatorSeries[];
  /** Series whose latest value was judged `breach`. */
  breaches: number;
  /** Series whose latest value was judged `near` or `dip`. */
  warnings: number;
  /** Series trending the wrong way. */
  worse: number;
}

/** Each category in page order with the indicator ids it takes; the first match wins. */
const categories: [Category, RegExp][] = [
  [{ id: 'tests', label: 'Tests and coverage' }, /^(tests|coverage)\//],
  [
    { id: 'complexity', label: 'Complexity' },
    /^(complexity|smells)\/|^classes\/(?!count$)|^metrics\/(?!code-lines|files|long-files|function-length)/,
  ],
  [{ id: 'duplication', label: 'Duplication' }, /^duplicates\//],
  [
    { id: 'architecture', label: 'Architecture' },
    /^(architecture|graph)\/|^unused\/(export|file)$/,
  ],
  [{ id: 'dependencies', label: 'Dependencies' }, /^(deps|lockfile|licenses|runtime|unused)\//],
  [
    { id: 'security', label: 'Security' },
    /^(security|secrets|vulnerabilities|sarif|actions|container)\/|^workflows\/zizmor$/,
  ],
  [{ id: 'docs', label: 'Docs and community' }, /^(docs|community|repository|notes)\//],
  [{ id: 'api', label: 'API and types' }, /^(api|types)\//],
  [{ id: 'size', label: 'Size' }, /^(metrics|classes)\//],
  [{ id: 'performance', label: 'Performance' }, /^bench\//],
  [{ id: 'tooling', label: 'CI and tooling' }, /^(ci|workflows|shell|manifest)\//],
  [{ id: 'features', label: 'Features' }, /^features\//],
];

const other: Category = { id: 'other', label: 'Other' };

export function categoryOf(indicator: string): Category {
  return categories.find(([, pattern]) => pattern.test(indicator))?.[0] ?? other;
}

/** The series under their categories, in page order, leaving out the empty ones. */
export function byCategory(series: readonly IndicatorSeries[]): CategoryGroup[] {
  const groups = Map.groupBy(series, (each) => categoryOf(each.indicator).id);
  return [...categories.map(([category]) => category), other].flatMap((category) => {
    const members = groups.get(category.id) ?? [];
    return members.length === 0 ? [] : [groupOf(category, members)];
  });
}

function groupOf(category: Category, series: IndicatorSeries[]): CategoryGroup {
  const latest = series.map((each) => each.points.at(-1)?.status);
  return {
    category,
    series,
    breaches: latest.filter((status) => status === 'breach').length,
    warnings: latest.filter((status) => status === 'near' || status === 'dip').length,
    worse: series.filter((each) => each.trend?.heading === 'worse').length,
  };
}
