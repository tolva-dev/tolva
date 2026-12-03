import type { CheckReport, Signal } from '@tolva/core';
import { html, type Html } from './html.ts';
import { badge, empty, table } from './parts.ts';

/** How far below its node a file's name sits, and how long a name is shown whole. */
const labelGap = 20;
const longestName = 22;

/** A cycle as a check reports it: the files that import each other. */
export interface Cycle {
  rule: string;
  members: string[];
}

/** Every signal of the report whose value lists the members of a cycle. */
export function cyclesOf(report: CheckReport): Cycle[] {
  return report.aspects
    .flatMap((aspect) => aspect.indicators)
    .flatMap((indicator) => indicator.signals)
    .flatMap((signal) => membersOf(signal).map((members) => ({ rule: signal.rule, members })));
}

function membersOf(signal: Signal): string[][] {
  const value = signal.value as { members?: unknown } | undefined;
  const members = Array.isArray(value?.members) ? value.members.map(String) : [];
  return members.length > 1 ? [members] : [];
}

/** Each cycle drawn as a ring of its files, with the files listed beside it as text. */
export function cyclesBody(cycles: Cycle[]): Html {
  if (cycles.length === 0) return empty('No import cycles.');
  return html`<div class="cards">
    ${cycles.map(
      (cycle, index) =>
        html`<article class="card">
          <h3>Cycle ${index + 1}: ${cycle.members.length} files</h3>
          ${cycle.members.length <= 12 ? ringSvg(cycle.members) : ''}
          <ol>
            ${cycle.members.map((member) => html`<li><code>${member}</code></li>`)}
          </ol>
        </article>`,
    )}
  </div>`;
}

/** The files on a circle, joined in the order the cycle lists them. */
export function ringSvg(members: string[], size = 280): Html {
  const center = size / 2;
  const radius = size / 2 - 40;
  const points = members.map((_, index) => {
    const angle = (2 * Math.PI * index) / members.length - Math.PI / 2;
    return [center + radius * Math.cos(angle), center + radius * Math.sin(angle)].map(round);
  });
  const ring = points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const nodes = members.map((member, index) => node(member, points[index] ?? [0, 0]));
  return html`<svg
    class="ring chart"
    viewBox="0 0 ${size} ${size}"
    role="img"
    aria-label="${members.length} files that import each other"
  >
    <path d="${ring} Z" />
    ${nodes}
  </svg>`;
}

function node(member: string, [x, y]: number[]): Html {
  const name = member.split('/').at(-1) ?? member;
  return html`<g
    ><title>${member}</title><circle cx="${x}" cy="${y}" r="6" /><text
      x="${x}"
      y="${(y ?? 0) + labelGap}"
      text-anchor="middle"
      >${shortName(name)}</text
    ></g
  >`;
}

/** The report's indicators with their values and statuses. */
export function graphIndicators(report: CheckReport): Html {
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return table({
    caption: 'Graph indicators',
    head: ['Indicator', 'Value', 'Status', 'Signals'],
    rows: indicators.map((indicator) => [
      html`<code>${indicator.id}</code><br /><span class="muted">${indicator.summary}</span>`,
      `${indicator.value} ${indicator.unit}`.trim(),
      badge(indicator.status),
      String(indicator.signals.length),
    ]),
    none: 'The architecture checks did not run here.',
  });
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function shortName(name: string): string {
  return name.length > longestName ? `${name.slice(0, longestName - 1)}…` : name;
}
