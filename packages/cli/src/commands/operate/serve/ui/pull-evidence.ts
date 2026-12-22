import { fileLink, unlinked } from './forge-links.ts';
import { html, link, time, type Html } from './html.ts';
import type { HeadLinks } from './pull-findings.ts';
import { badge, empty, section, stats, table } from './parts.ts';
import type { EventOf } from './pull-model.ts';

type Runtime = EventOf<'claim/result' | 'smoke/result' | 'differential/result'>;
type Step = EventOf<'recipe/result'>['payload']['steps'][number];

/** The recipe that made the pull request: each step's gate, the attempt kept, and its evidence. */
export function recipeSection(
  event: EventOf<'recipe/result'> | undefined,
  at: HeadLinks = unlinked,
): Html {
  if (!event) return section('Recipe evidence', empty('No recipe ran for this pull request.'));
  const recipe = event.payload;
  return section('Recipe evidence', [
    stats([
      ['Recipe', recipe.recipe],
      ['Work type', recipe.workType ?? '-'],
      ['Stage', recipe.stage],
    ]),
    recipe.test ? html`<p>Tests ran with <code>${recipe.test}</code>.</p>` : html``,
    table({
      caption: 'Recipe steps',
      head: ['Step', 'Gate', 'Agent', 'Detail', 'Evidence'],
      rows: recipe.steps.map((step) => [
        html`<code>${step.step}</code>`,
        badge(step.status),
        step.agent ? `${step.agent}${step.attempt === undefined ? '' : ` #${step.attempt}`}` : '-',
        step.detail ?? '',
        stepEvidence(step, at),
      ]),
      none: 'The recipe recorded no steps.',
    }),
  ]);
}

function stepEvidence(step: Step, { repo, links, head }: HeadLinks): Html {
  if (step.evidence.length === 0) return html`<span class="muted">-</span>`;
  return html`${step.evidence.map(
    (item) =>
      html`<div>
        <strong>${item.kind}</strong>: ${item.detail}
        ${item.paths.map((path, index) => html`${index > 0 ? ', ' : ''}${fileLink(links, repo, { ref: head, path })}`)}
      </div>`,
  )}`;
}

/** Feature claims, smoke checks, and differential checks of the head, with their recordings. */
export function runtimeSection(results: Runtime[]): Html {
  return section(
    'Runtime evidence',
    table({
      caption: 'Runtime results',
      head: ['Check', 'Name', 'Side', 'Result', 'Why', 'Recordings'],
      rows: results.map((event) => [
        event.kind.replace('/result', ''),
        runtimeName(event),
        'side' in event.payload ? event.payload.side : 'base → head',
        badge(event.payload.result),
        event.payload.reason ?? '',
        recordingLinks(event.payload.recordings ?? []),
      ]),
      none: 'No runtime checks ran on this head.',
    }),
    'Recordings stay on this machine; each link opens what the run printed and kept.',
  );
}

function runtimeName(event: Runtime): Html {
  if (event.kind === 'claim/result')
    return html`<code>${event.payload.feature}</code> ${event.payload.claim}`;
  if (event.kind === 'differential/result')
    return html`${event.payload.name}${event.payload.input ? html` <code>${event.payload.input}</code>` : ''}`;
  return html`${event.payload.name}`;
}

/** Links to the recordings, served read-only under `/recordings/`. */
function recordingLinks(paths: readonly string[]): Html {
  if (paths.length === 0) return html`<span class="muted">-</span>`;
  return html`${paths.map((path) => html`<div>${link(recordingHref(path), path.split('/').slice(-2).join('/'))}</div>`)}`;
}

export function recordingHref(path: string): string {
  return `/recordings/${path.split('/').filter(Boolean).map(encodeURIComponent).join('/')}`;
}

/** Every command run on the pull request, newest first. */
export function commandsSection(runs: EventOf<'command/run'>[]): Html {
  const outcomes = ['ok', 'negative', 'error', 'waiting'];
  return section(
    'Commands',
    table({
      caption: 'Commands run on this pull request',
      head: ['At', 'Command', 'Outcome', 'Took'],
      rows: runs.map((event) => [
        time(event.at),
        html`<code>${event.payload.command}</code>`,
        badge(outcomes[event.payload.code] ?? String(event.payload.code)),
        event.payload.durationMs === undefined
          ? '-'
          : `${Math.round(event.payload.durationMs / 1000)} s`,
      ]),
      none: 'No command ran on this pull request.',
    }),
  );
}
