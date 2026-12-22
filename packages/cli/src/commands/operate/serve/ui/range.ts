import { href, html, link, type Html } from './html.ts';

/** The window a page reads, in days, from `range` in the query; the first of `ranges` by default. */
export function rangeOf(query: URLSearchParams, ranges: readonly string[]): string {
  const asked = query.get('range') ?? '';
  return ranges.includes(asked) ? asked : (ranges[0] ?? '30');
}

/** The ISO date `days` before `now`. */
export function daysBefore(days: string, now = new Date()): string {
  return new Date(now.getTime() - Number(days) * 86_400_000).toISOString().slice(0, 10);
}

/** The windows a page offers as one segmented control, the current one lit. */
export function rangeLinks(
  path: string,
  repo: string | undefined,
  ranges: readonly string[],
  range: string,
): Html {
  const item = (days: string) =>
    days === range
      ? html`<strong aria-current="true">${days} days</strong>`
      : link(href(path, { repo, range: days }), `${days} days`);
  return html`<nav class="segmented" aria-label="Window">${ranges.map(item)}</nav>`;
}
