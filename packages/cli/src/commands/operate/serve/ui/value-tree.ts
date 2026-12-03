import { html, type Html } from './html.ts';
import { empty, table } from './parts.ts';

const maxDepth = 4;

/**
 * Any JSON result as escaped markup: an object as a list of its fields, a list of objects as a
 * table, anything else as text. For results whose shape this page does not know yet.
 */
export function valueTree(value: unknown, depth = 0): Html {
  if (value === null || value === undefined) return html`<span class="muted">-</span>`;
  if (Array.isArray(value)) return listOf(value, depth);
  if (typeof value === 'object') return fieldsOf(value as Record<string, unknown>, depth);
  return html`${String(value)}`;
}

function fieldsOf(record: Record<string, unknown>, depth: number): Html {
  if (depth >= maxDepth) return html`<code>${JSON.stringify(record)}</code>`;
  const entries = Object.entries(record);
  if (entries.length === 0) return empty('Nothing.');
  return html`<dl class="fields-of">
    ${entries.map(
      ([key, item]) =>
        html`<dt>${key}</dt>
          <dd>${valueTree(item, depth + 1)}</dd>`,
    )}
  </dl>`;
}

function listOf(items: unknown[], depth: number): Html {
  if (items.length === 0) return empty('None.');
  const records = items.every(
    (item) => typeof item === 'object' && item !== null && !Array.isArray(item),
  );
  if (!records || depth >= maxDepth)
    return html`${items.map((item) => html`<div>${valueTree(item, depth + 1)}</div>`)}`;
  const keys = [...new Set(items.flatMap((item) => Object.keys(item as object)))].slice(0, 8);
  return table({
    caption: 'Items',
    head: keys,
    rows: items.map((item) =>
      keys.map((key) => cellOf((item as Record<string, unknown>)[key], depth)),
    ),
    none: '',
  });
}

function cellOf(value: unknown, depth: number): Html {
  return typeof value === 'object' && value !== null
    ? html`<code>${JSON.stringify(value)}</code>`
    : valueTree(value, depth + 1);
}
