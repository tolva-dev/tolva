import type { RatesView } from '../../rates/index.ts';
import type { LogView } from '../../log/index.ts';
import { barsSvg } from './bars.ts';
import { html, time, type Html } from './html.ts';
import {
  allStats,
  commandStats,
  durationText,
  percent,
  runsPerDay,
  type CommandStats,
} from './job-stats.ts';
import { notice, section, stats, table } from './parts.ts';
import { ofKind } from './pull-model.ts';
import { daysBefore, rangeLinks, rangeOf } from './range.ts';
import { ratesSection } from './rates-table.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import type { View } from './view.ts';

const ranges = ['30', '7', '90'];

/** The most runs one page reads; a busier window counts its newest runs only. */
const runLimit = 20_000;

/** What tolva's commands did in a window: outcomes, error rates, durations, and pull request outcomes. */
export const jobsView: View = {
  path: '/jobs',
  label: 'Job analytics',
  async render({ ctx, repo, query }) {
    const range = rangeOf(query, ranges);
    const since = daysBefore(range);
    const [log, rates] = await Promise.all([
      readCommand<LogView>(ctx, [
        'operate:log',
        '--kind',
        'command/run',
        '--since',
        since,
        '--limit',
        String(runLimit),
        ...repoFlag(repo),
      ]),
      readCommand<RatesView>(ctx, ['operate:rates', '--since', since, ...repoFlag(repo)]),
    ]);
    return {
      title: 'Job analytics',
      lede: 'How tolva’s commands ran: how often, how they ended, and how long they took, then how its pull requests fared.',
      body: html`<div class="toolbar">${rangeLinks('/jobs', repo, ranges, range)}</div>
        ${jobsBody(log, rates, repo)}`,
      refresh: 300,
    };
  },
};

export function jobsBody(log: Read<LogView>, rates: Read<RatesView>, repo?: string): Html {
  if (!log.ok) return notice(`Could not read the run log: ${log.error}`);
  const runs = ofKind(log.result.events, 'command/run');
  const all = allStats(runs);
  const days = runsPerDay(runs);
  const capped =
    runs.length >= runLimit
      ? notice(`Only the newest ${runLimit} runs of this window are counted.`)
      : '';
  return html`${capped}${totals(all)}
  ${section(
    'Runs per day',
    html`<figure class="chart-panel">
      ${barsSvg(
        days.map((day) => ({
          value: day.runs,
          marked: day.errors,
          title: `${day.day}: ${day.runs} runs, ${day.errors} errors`,
        })),
        `Runs per day over ${days.length} days`,
      )}
      <figcaption>
        <span>${days[0]?.day ?? ''}</span><span>Errors in red</span
        ><span>${days.at(-1)?.day ?? ''}</span>
      </figcaption>
    </figure>`,
  )}
  ${section('By command', commandTable(commandStats(runs)), 'Negative means the command finished and said no, such as a failing verdict; error means it could not finish.')}
  ${ratesSection(rates, repo)}`;
}

function totals(all: CommandStats): Html {
  return stats([
    ['Runs', all.runs],
    ['Errors', percent(all.errorRate)],
    ['Median run', durationText(all.medianMs)],
    ['p90 run', durationText(all.p90Ms)],
    ['Waiting', all.outcomes.waiting ?? 0],
  ]);
}

function commandTable(rows: CommandStats[]): Html {
  return table({
    caption: 'Runs by command',
    head: [
      'Command',
      'Runs',
      'ok',
      'Negative',
      'Error',
      'Waiting',
      'Error rate',
      'Median',
      'p90',
      'Last run',
    ],
    rows: rows.map((row) => [
      html`<code>${row.command}</code>`,
      row.runs,
      row.outcomes.ok ?? 0,
      row.outcomes.negative ?? 0,
      row.outcomes.error ?? 0,
      row.outcomes.waiting ?? 0,
      percent(row.errorRate),
      durationText(row.medianMs),
      durationText(row.p90Ms),
      time(row.lastAt),
    ]),
    none: 'No command ran in this window.',
  });
}
