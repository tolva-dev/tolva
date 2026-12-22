import { html, raw, type Html } from './html.ts';
import { numericColumns } from './numeric.ts';

type Cell = Html | string | number;

export interface TableOptions {
  caption: string;
  head: string[];
  rows: Cell[][];
  /** What the table says when it has no rows. */
  none: string;
  /** Show the caption as the table's visible title, such as a table among several in a grid. */
  titled?: boolean;
}

/**
 * A captioned table that scrolls on its own at phone width, or a line saying it is empty. Columns
 * holding only numbers align right.
 */
export function table({ caption, head, rows, none, titled }: TableOptions): Html {
  if (rows.length === 0) return empty(none);
  const numeric = numericColumns(rows);
  const align = (index: number) => (numeric[index] ? raw(' class="num"') : '');
  return html`<div class="table" role="region" aria-label="${caption}" tabindex="0">
    <table>
      <caption class="${titled ? 'title' : 'sr-only'}">
        ${caption}
      </caption>
      <thead>
        <tr>
          ${head.map((name, index) => html`<th scope="col" ${align(index)}>${name}</th>`)}
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          (row) =>
            html`<tr>
              ${row.map((cell, index) => html`<td${align(index)}>${cell}</td>`)}
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

/** Tones a status word can take; the word itself always says the status, colour only repeats it. */
const tones: Record<string, string> = {
  pass: 'good',
  ok: 'good',
  passed: 'good',
  merged: 'good',
  improved: 'good',
  better: 'good',
  same: 'good',
  open: 'warn',
  'needs-decision': 'warn',
  decide: 'warn',
  pending: 'warn',
  waiting: 'warn',
  dip: 'warn',
  near: 'warn',
  neutral: 'warn',
  unchecked: 'warn',
  changed: 'warn',
  skipped: 'quiet',
  inform: 'quiet',
  flat: 'quiet',
  fail: 'bad',
  failed: 'bad',
  error: 'bad',
  negative: 'bad',
  block: 'bad',
  reject: 'bad',
  breach: 'bad',
  running: 'good',
  stopped: 'bad',
  over: 'bad',
  worse: 'bad',
  reverted: 'bad',
  critical: 'bad',
  high: 'bad',
  medium: 'warn',
  low: 'quiet',
};

export function badge(word: string | null | undefined): Html {
  const text = word ?? 'unknown';
  const tone = Object.hasOwn(tones, text) ? tones[text] : 'quiet';
  return html`<span class="badge ${tone}">${text}</span>`;
}

export function section(title: string, body: Html | Html[], intro?: string): Html {
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return html`<section aria-labelledby="${id}">
    <header class="section-head">
      <h2 id="${id}">${title}</h2>
      ${intro ? html`<p>${intro}</p>` : ''}
    </header>
    ${body}
  </section>`;
}

export function empty(text: string): Html {
  return html`<p class="empty">${text}</p>`;
}

/** A notice for what could not be read, such as a command that failed. */
export function notice(text: string): Html {
  return html`<p class="notice" role="note">${text}</p>`;
}

/** Labelled numbers in a row, such as counts on an overview. */
export function stats(items: [string, Cell][]): Html {
  return html`<dl class="stats">
    ${items.map(
      ([label, value]) =>
        html`<div>
          <dt>${label}</dt>
          <dd>${value}</dd>
        </div>`,
    )}
  </dl>`;
}
