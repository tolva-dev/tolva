import { html, type Html } from './html.ts';
import { masked } from './mask.ts';
import { empty, notice, section } from './parts.ts';
import { valueTree } from './value-tree.ts';

/** A config file as read: its value when it parsed, and what is wrong with it otherwise. */
export interface ConfigRead {
  /** Where it was read from, as a person would find it. */
  source: string;
  value: Record<string, unknown> | undefined;
  issues: { message: string }[];
}

/** Each top-level setting of a config as a card, masked; the file's problems first. */
export function configSections(read: ConfigRead, none: string): Html {
  const entries = Object.entries(read.value ?? {});
  const problems = read.issues.map((issue) => notice(`${read.source}: ${issue.message}`));
  const body =
    entries.length === 0
      ? empty(none)
      : html`<div class="cards settings">
          ${entries.map(([key, value]) => settingCard(key, masked(value, key)))}
        </div>`;
  const intro = `Read from ${read.source}. Secrets and URLs are masked.`;
  return html`${problems}${section('Settings', body, intro)}`;
}

/** One part of a config, such as `agents.limits`, masked; a line saying it is unset otherwise. */
export function configPart(title: string, value: unknown, none: string, intro?: string): Html {
  const leaves = flatten(masked(value));
  const body =
    leaves.length === 0 ? empty(none) : html`<div class="card">${leafList(leaves)}</div>`;
  return section(title, body, intro);
}

/** Nested settings as dotted paths to their values: `limits.subscription.weekly` → 90. */
export function flatten(value: unknown, prefix = ''): [string, unknown][] {
  if (!isRecord(value)) return value === undefined ? [] : [[prefix, value]];
  return Object.entries(value).flatMap(([key, item]) =>
    flatten(item, prefix ? `${prefix}.${key}` : key),
  );
}

function settingCard(key: string, value: unknown): Html {
  const leaves = isRecord(value) ? flatten(value) : [];
  return html`<article class="card">
    <h3><code>${key}</code></h3>
    ${isRecord(value) ? leafList(leaves) : leafValue(value)}
  </article>`;
}

function leafList(leaves: [string, unknown][]): Html {
  if (leaves.length === 0) return empty('Set, with nothing in it.');
  return html`<dl class="fields-of settings-list">
    ${leaves.map(
      ([path, leaf]) =>
        html`<dt><code>${path}</code></dt>
          <dd>${leafValue(leaf)}</dd>`,
    )}
  </dl>`;
}

function leafValue(value: unknown): Html {
  if (Array.isArray(value) && value.every((item) => !isRecord(item)))
    return html`<span class="chips"
      >${value.map((item) => html`<code>${String(item)}</code>`)}</span
    >`;
  return valueTree(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
