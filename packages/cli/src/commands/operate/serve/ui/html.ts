import { escapeXml } from '../charts.ts';

/** Markup that is already escaped; every other value is text and gets escaped. */
export interface Html {
  readonly html: string;
}

type Part = Html | string | number | null | undefined | false | readonly Part[];

/** A template tag that escapes every interpolated value unless it is `Html`. */
export function html(strings: TemplateStringsArray, ...values: Part[]): Html {
  return raw(strings.reduce((out, text, index) => out + text + partText(values[index]), ''));
}

export function raw(markup: string): Html {
  return { html: markup };
}

export function esc(text: string | number): string {
  return escapeXml(String(text));
}

/** A link within the server, its query built from the given parameters (empty ones left out). */
export function href(
  path: string,
  params: Record<string, string | number | undefined> = {},
): string {
  const query = new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) =>
      value === undefined || value === '' ? [] : [[key, String(value)]],
    ),
  ).toString();
  return query ? `${path}?${query}` : path;
}

/** An outside URL only when it is http or https; anything else (javascript:, data:) is dropped. */
export function outsideUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}

export function link(target: string, text: string | number): Html {
  return html`<a href="${target}">${text}</a>`;
}

export function time(at: string | undefined | null): Html {
  if (!at) return html`<span class="muted">-</span>`;
  return html`<time datetime="${at}">${at.replace('T', ' ').replace(/\.\d+Z$|Z$/, '')}</time>`;
}

export function short(sha: string | undefined | null): string {
  return sha ? sha.slice(0, 12) : '-';
}

function partText(part: Part): string {
  if (part === null || part === undefined || part === false) return '';
  if (Array.isArray(part)) return part.map(partText).join('');
  if (typeof part === 'object' && 'html' in part) return part.html;
  return esc(part as string | number);
}
