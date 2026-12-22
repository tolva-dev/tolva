import { columns } from '../columns.ts';
import type { IndicatorsView } from './index.ts';
import type { IndicatorSeries } from './series.ts';

const header = ['repository', 'indicator', 'points', 'latest', 'best', 'drawdown', 'trend'];

/** One line per repository and indicator: the latest value against its high-water mark. */
export function renderIndicators({ since, series }: IndicatorsView): string {
  if (series.length === 0)
    return since === null ? 'No indicator values recorded.' : `No indicator values since ${since}.`;
  return columns([header, ...series.map(cellsOf)]).join('\n');
}

function cellsOf(row: IndicatorSeries): string[] {
  return [
    row.repo,
    row.indicator,
    String(row.points.length),
    String(row.latest),
    String(row.best),
    String(row.drawdown),
    row.trend?.heading ?? '-',
  ];
}
