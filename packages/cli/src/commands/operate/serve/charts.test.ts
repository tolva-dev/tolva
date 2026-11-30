import { describe, expect, it } from 'vitest';
import { chartDescription, chartScript, chartSvg, escapeXml, markerSvg } from './charts.ts';

const series = (values: number[], statuses: (string | null)[] = []) => ({
  indicator: 'unused/export',
  points: values.map((value, index) => ({
    at: `2026-11-0${index + 1}`,
    value,
    status: statuses[index] ?? 'ok',
  })),
  latest: values.at(-1) ?? 0,
  best: Math.min(...values),
  drawdown: (values.at(-1) ?? 0) - Math.min(...values),
});

describe('chartSvg', () => {
  it('draws the series scaled into the box with the high-water mark', () => {
    const svg = chartSvg(series([3, 1, 2]), 112, 32);
    expect(svg).toContain('<path d="M6 6 L56 26 L106 16" class="series" fill="none"/>');
    expect(svg).toContain('<line x1="0" x2="112" y1="26" y2="26" class="best"');
    expect(svg).toContain('<title>High-water mark 1</title>');
  });

  it('is an image with a title and a description', () => {
    const svg = chartSvg(series([3, 1, 2]));
    expect(svg).toMatch(/^<svg [^>]*role="img"/);
    expect(svg).toContain('<title>unused/export: 2, best 1</title>');
    expect(svg).toContain(
      '<desc>3 values from 2026-11-01 to 2026-11-03; drawdown 1 from the high-water mark.</desc>',
    );
  });

  it('marks the last value and every value off its best by shape', () => {
    const svg = chartSvg(series([1, 2, 3, 1], ['ok', 'dip', 'breach', 'ok']));
    expect(svg.match(/class="marker /g)).toHaveLength(3);
    expect(svg).toContain('class="marker dip"');
    expect(svg).toContain('class="marker breach"');
  });

  it('centres a single value and a flat series', () => {
    expect(chartSvg(series([4]), 100, 40)).toContain('<path d="M50 20"');
    expect(chartSvg(series([2, 2]), 100, 40)).toContain('d="M6 20 L94 20"');
  });
});

describe('markerSvg', () => {
  it.each([
    ['ok', '<circle cx="10" cy="20" r="3"/>'],
    ['dip', '<rect x="7" y="17" width="6" height="6"/>'],
    ['near', '<path d="M10 16L14 23L6 23Z"/>'],
    ['breach', '<path d="M7 17L13 23M13 17L7 23" stroke-width="2"/>'],
    [null, '<circle cx="10" cy="20" r="3"/>'],
  ])('draws %s as its own shape with a text label', (status, shape) => {
    const svg = markerSvg({ at: '2026-11-01', value: 4, status }, 10, 20);
    expect(svg).toContain(shape);
    expect(svg).toContain(`<title>4 at 2026-11-01 (${status ?? 'not judged'})</title>`);
  });
});

describe('text', () => {
  it('escapes markup and describes an empty series', () => {
    expect(escapeXml(`<a href="x">&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;',
    );
    expect(chartDescription({ ...series([1]), points: [] })).toBe(
      '0 values; drawdown 0 from the high-water mark.',
    );
  });

  it('gives the page plain script that declares the chart functions', () => {
    const declared = new Function(`${chartScript}\nreturn chartSvg;`)() as typeof chartSvg;
    expect(declared(series([3, 1, 2]))).toBe(chartSvg(series([3, 1, 2])));
  });
});
