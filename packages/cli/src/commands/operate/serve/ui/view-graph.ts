import type { CheckReport } from '@tolva/core';
import { cyclesBody, cyclesOf, graphIndicators } from './graph-cycles.ts';
import { html, type Html } from './html.ts';
import { notice, section } from './parts.ts';
import { readCommand, readInClone, type Read } from './read.ts';
import type { PageRequest, View } from './view.ts';
import { indicatorsBody, type IndicatorsResult } from './view-indicators.ts';

/** The module whose checks measure the import graph. */
const graphModule = 'architecture';

/**
 * The import graph's indicators over time from the run log, and, on request, its cycles measured
 * now in the repository's clone (nothing is recorded: a page view is not a measurement).
 */
export const graphView: View = {
  path: '/graph',
  label: 'Graph',
  async render(request) {
    if (!request.repo)
      return {
        title: 'Dependency graph',
        body: notice('Choose a repository to see its import graph.'),
      };
    const [history, links] = await Promise.all([
      readCommand<IndicatorsResult>(request.ctx, ['operate:indicators', '--repo', request.repo]),
      request.forge,
    ]);
    const measured =
      request.query.get('measure') === '1' && request.fromHere ? await measure(request) : undefined;
    const body = html`${section(
      'Over time',
      indicatorsBody(history, (series) => series.indicator.startsWith('graph/'), undefined, links),
    )}
    ${section('Cycles', measured === undefined ? measureForm(request.repo) : measuredBody(measured), 'Files that import each other, measured on the clone’s working tree.')}`;
    return { title: 'Dependency graph', body };
  },
};

async function measure({ ctx, repo }: PageRequest): Promise<Read<CheckReport>> {
  return readInClone<CheckReport>(ctx, repo ?? '', ['quality:check', graphModule]);
}

function measureForm(repo: string): Html {
  return html`<form method="get" action="/graph">
    <input type="hidden" name="repo" value="${repo}" />
    <input type="hidden" name="measure" value="1" /><button type="submit" class="primary">
      Measure the graph now
    </button>
    <span class="muted"> Runs the ${graphModule} checks on the clone; it can take a while.</span>
  </form>`;
}

function measuredBody(read: Read<CheckReport>): Html {
  if (!read.ok) return notice(`Could not measure the graph: ${read.error}`);
  const cycles = cyclesOf(read.result);
  return html`${cyclesBody(cycles)}
    <h3>Measured now</h3>
    ${graphIndicators(read.result)}`;
}
