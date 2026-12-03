export type Direction = 'up' | 'down';
export type IndicatorStatus = 'ok' | 'dip' | 'near' | 'breach';
export type Weight = 'critical' | 'high' | 'normal' | 'low';

export interface Trend {
  window: number;
  slope: number;
  heading: 'better' | 'worse' | 'flat';
}

export interface IndicatorEvaluation {
  best: number;
  drawdown: number;
  trend: Trend | null;
  status: IndicatorStatus;
}

export interface IndicatorInput {
  value: number;
  direction: Direction;
  history: readonly number[];
  tolerance: number | null;
  window?: number;
}

const countTolerances: Record<Weight, number | null> = {
  critical: 0,
  high: 1,
  normal: 3,
  low: null,
};
const nearShare = 0.75;
const minTrendPoints = 10;
const trendShare = 0.5;

export function countTolerance(weight: Weight): number | null {
  return countTolerances[weight];
}

export function evaluateIndicator({
  value,
  direction,
  history,
  tolerance,
  window = 30,
}: IndicatorInput) {
  const values = [...history, value];
  const best = direction === 'down' ? Math.min(...values) : Math.max(...values);
  const drawdown = Math.abs(value - best);
  const trend = trendOf(values.slice(-window), direction);
  return {
    best,
    drawdown,
    trend,
    status: statusOf(drawdown, tolerance, trend),
  } satisfies IndicatorEvaluation;
}

function statusOf(
  drawdown: number,
  tolerance: number | null,
  trend: Trend | null,
): IndicatorStatus {
  if (tolerance !== null && drawdown > tolerance) return 'breach';
  if (sustainedDecline(trend, drawdown, tolerance)) return 'breach';
  if (tolerance !== null && tolerance > 0 && drawdown >= tolerance * nearShare) return 'near';
  return drawdown > 0 ? 'dip' : 'ok';
}

function sustainedDecline(
  trend: Trend | null,
  drawdown: number,
  tolerance: number | null,
): boolean {
  if (!trend || trend.heading !== 'worse' || drawdown === 0 || tolerance === null) return false;
  const decline = Math.abs(trend.slope) * (trend.window - 1);
  return trend.window >= minTrendPoints && decline > tolerance * trendShare;
}

function trendOf(values: number[], direction: Direction): Trend | null {
  if (values.length < 3) return null;
  const slope = slopeOf(values);
  const improving = direction === 'up' ? slope > 0 : slope < 0;
  const heading = Math.abs(slope) < 1e-9 ? 'flat' : improving ? 'better' : 'worse';
  return { window: values.length, slope, heading };
}

/** The least-squares slope of the values per step. */
export function slopeOf(values: readonly number[]): number {
  const meanX = (values.length - 1) / 2;
  const meanY = values.reduce((sum, y) => sum + y, 0) / values.length;
  const covariance = values.reduce((sum, y, x) => sum + (x - meanX) * (y - meanY), 0);
  const variance = values.reduce((sum, _, x) => sum + (x - meanX) ** 2, 0);
  return covariance / variance;
}
