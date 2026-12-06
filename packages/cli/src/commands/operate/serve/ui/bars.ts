import { escapeXml } from '../charts.ts';
import { raw, type Html } from './html.ts';

/** One bar: its height, the part of it to mark (such as errors), and what it says on hover. */
export interface Bar {
  value: number;
  marked?: number;
  title: string;
}

/** Bars side by side, scaled to the tallest, each titled for hover and screen readers. */
export function barsSvg(bars: readonly Bar[], label: string, width = 320, height = 96): Html {
  const high = Math.max(...bars.map((bar) => bar.value), 0);
  const step = bars.length === 0 ? width : width / bars.length;
  const tall = (value: number) => (high === 0 ? 1 : Math.max(1, (value / high) * (height - 4)));
  const rect = (index: number, value: number, kind: string, title: string) => {
    const x = (index * step + 1).toFixed(1);
    const size = `width="${Math.max(1, step - 2).toFixed(1)}" height="${tall(value).toFixed(1)}"`;
    return `<rect class="${kind}" x="${x}" y="${(height - tall(value)).toFixed(1)}" ${size}>${title}</rect>`;
  };
  const shapes = bars.flatMap((bar, index) => {
    const title = `<title>${escapeXml(bar.title)}</title>`;
    const marked = bar.marked ? [rect(index, bar.marked, 'marked', title)] : [];
    return [rect(index, bar.value, 'bar', title), ...marked];
  });
  return raw(
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 ${width} ${height}" class="chart bars" preserveAspectRatio="none"><title>${escapeXml(label)}</title>${shapes.join('')}</svg>`,
  );
}
