import { html, type Html } from './html.ts';
import { badge, empty, section, stats, table } from './parts.ts';
import type { EventOf } from './pull-model.ts';

type Tradeoff = EventOf<'tradeoff/result'>['payload'];

/** The net change across indicators, each delta's share, and the offsets and requirements. */
export function tradeoffSection(event: EventOf<'tradeoff/result'> | undefined): Html {
  if (!event) return section('Trade-off', empty('No trade-off recorded for this pull request.'));
  const tradeoff = event.payload;
  return section('Trade-off', [
    stats([
      ['Net', signed(tradeoff.net)],
      ['Class', badge(tradeoff.class)],
      ['Band', `±${tradeoff.band}`],
    ]),
    deltaTable(tradeoff),
    offsetTable(tradeoff),
    requirementTable(tradeoff),
    tradeoff.intent
      ? html`<p>
          Intent (${tradeoff.intent.agent}): ${badge(tradeoff.intent.justified)}
          ${tradeoff.intent.reason}
        </p>`
      : html``,
  ]);
}

function deltaTable({ deltas }: Tradeoff): Html {
  return table({
    caption: 'Indicator deltas',
    head: ['Indicator', 'Aspect', 'Weight', 'Base', 'Head', 'Delta', 'Score'],
    rows: deltas.map((delta) => [
      html`<code>${delta.id}</code
        >${delta.informational ? html` <span class="muted">(informational)</span>` : ''}`,
      delta.aspect,
      delta.weight,
      value(delta.base, delta.unit),
      value(delta.head, delta.unit),
      delta.delta === null ? '-' : signed(delta.delta),
      delta.score === null ? '-' : signed(delta.score),
    ]),
    none: 'No indicator moved.',
  });
}

function offsetTable({ offsets }: Tradeoff): Html {
  if (offsets.length === 0) return html``;
  return html`<h3>Offsetting rules</h3>
    ${table({
      caption: 'Offsetting rules',
      head: ['Rule', 'Findings', 'Lowered to', 'Applied', 'Why'],
      rows: offsets.map((offset) => [
        String(offset.rule),
        offset.finding.join(', '),
        offset.effect ?? 'one step',
        badge(offset.applied ? 'pass' : 'skipped'),
        offset.reason,
      ]),
      none: '',
    })}`;
}

function requirementTable({ requirements = [] }: Tradeoff): Html {
  if (requirements.length === 0) return html``;
  return html`<h3>Requirements</h3>
    ${table({
      caption: 'Work type requirements',
      head: ['Work type', 'Indicator', 'Check', 'Met', 'Why'],
      rows: requirements.map((item) => [
        item.workType,
        html`<code>${item.indicator}</code>`,
        item.check,
        badge(item.met === null ? 'unknown' : item.met ? 'pass' : 'fail'),
        item.reason,
      ]),
      none: '',
    })}`;
}

function value(number: number | null, unit: string): string {
  return number === null ? '-' : `${number} ${unit}`.trim();
}

function signed(number: number): string {
  const rounded = Math.round(number * 1000) / 1000;
  return rounded > 0 ? `+${rounded}` : String(rounded);
}
