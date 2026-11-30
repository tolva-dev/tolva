/**
 * Inline SVG line charts of indicator series. The page embeds these functions' source, so each is
 * a plain function declaration that uses only the others and the series fields it is given.
 */

interface ChartPoint {
  at: string;
  value: number;
  status: string | null;
}

interface ChartSeries {
  indicator: string;
  points: ChartPoint[];
  latest: number;
  best: number;
  drawdown: number;
}

/** A line chart of one series with its high-water mark and a marker shape per status. */
export function chartSvg(series: ChartSeries, width = 240, height = 64): string {
  const pad = 6;
  const values = series.points.map((point) => point.value);
  const low = Math.min(...values, series.best);
  const high = Math.max(...values, series.best);
  const x = (index: number) =>
    values.length < 2 ? width / 2 : pad + (index * (width - 2 * pad)) / (values.length - 1);
  const y = (value: number) =>
    high === low ? height / 2 : height - pad - ((value - low) * (height - 2 * pad)) / (high - low);
  const line = values.map(
    (value, index) => `${index === 0 ? 'M' : 'L'}${round(x(index))} ${round(y(value))}`,
  );
  const markers = series.points
    .map((point, index) => ({ point, index }))
    .filter(({ point, index }) => index === values.length - 1 || (point.status ?? 'ok') !== 'ok')
    .map(({ point, index }) => markerSvg(point, round(x(index)), round(y(point.value))));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="chart">`,
    `<title>${escapeXml(chartTitle(series))}</title>`,
    `<desc>${escapeXml(chartDescription(series))}</desc>`,
    `<line x1="0" x2="${width}" y1="${round(y(series.best))}" y2="${round(y(series.best))}" class="best" stroke-dasharray="4 3"><title>High-water mark ${series.best}</title></line>`,
    `<path d="${line.join(' ')}" class="series" fill="none"/>`,
    ...markers,
    '</svg>',
  ].join('');
}

/** A marker whose shape, not only its colour, says the status: circle, square, triangle, or cross. */
export function markerSvg(point: ChartPoint, x: number, y: number): string {
  const status = point.status ?? 'ok';
  const label = `<title>${escapeXml(`${point.value} at ${point.at} (${point.status ?? 'not judged'})`)}</title>`;
  const shapes: Record<string, string> = {
    ok: `<circle cx="${x}" cy="${y}" r="3"/>`,
    dip: `<rect x="${x - 3}" y="${y - 3}" width="6" height="6"/>`,
    near: `<path d="M${x} ${y - 4}L${x + 4} ${y + 3}L${x - 4} ${y + 3}Z"/>`,
    breach: `<path d="M${x - 3} ${y - 3}L${x + 3} ${y + 3}M${x + 3} ${y - 3}L${x - 3} ${y + 3}" stroke-width="2"/>`,
  };
  return `<g class="marker ${escapeXml(status)}">${label}${shapes[status] ?? shapes.ok}</g>`;
}

export function chartTitle(series: ChartSeries): string {
  return `${series.indicator}: ${series.latest}, best ${series.best}`;
}

export function chartDescription(series: ChartSeries): string {
  const count = series.points.length;
  const span =
    count === 0 ? '' : ` from ${series.points[0]?.at} to ${series.points[count - 1]?.at}`;
  return `${count} values${span}; drawdown ${series.drawdown} from the high-water mark.`;
}

export function escapeXml(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** The functions above as script source, for the page to declare them. */
export const chartScript = [chartSvg, markerSvg, chartTitle, chartDescription, escapeXml, round]
  .map(String)
  .join('\n');
