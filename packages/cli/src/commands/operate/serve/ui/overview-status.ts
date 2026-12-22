import type { StatusView } from '../../../repo/status/index.ts';
import { commitLink, fileLink, unlinked } from './forge-links.ts';
import { html, type Html } from './html.ts';
import { badge, empty, notice, section, stats, table } from './parts.ts';
import type { Read } from './read.ts';

type Aspect = StatusView['quality']['aspects'][number] & { score?: unknown };

const severity = ['ok', 'dip', 'near', 'breach'];

/** Purpose, features, and the recorded quality, from `repo:status` in the repository's clone. */
export function statusSection(read: Read<StatusView>, { repo, links } = unlinked): Html {
  if (!read.ok) return section('Status', notice(`No status: ${read.error}`));
  const { purpose, features, quality } = read.result;
  return section(
    'Status',
    stats([
      [
        'Purpose',
        purpose.written
          ? `written${purpose.issues.length ? `, ${purpose.issues.length} issues` : ''}`
          : 'not written',
      ],
      ...Object.entries(features).map(([status, count]): [string, number] => [
        `${status} features`,
        count,
      ]),
      ['Recorded', quality.commit ? commitLink(links, repo, quality.commit) : 'never'],
    ]),
    quality.recordedAt
      ? `Quality last recorded ${quality.recordedAt.replace('T', ' ').slice(0, 16)}.`
      : undefined,
  );
}

/**
 * Each aspect's weight and its indicators' worst status. An aspect score shows when `repo:status`
 * reports one; until then this is where the aspect panel goes.
 */
export function aspectsSection(read: Read<StatusView>): Html {
  const aspects: Aspect[] = read.ok ? read.result.quality.aspects : [];
  const scored = aspects.some((aspect) => typeof aspect.score === 'number');
  return section(
    'Aspects',
    table({
      caption: 'Aspects',
      head: ['Aspect', 'Weight', 'Indicators', 'Worst', ...(scored ? ['Score'] : [])],
      rows: aspects.map((aspect) => [
        aspect.id,
        aspect.weight,
        String(aspect.indicators.length),
        badge(worst(aspect)),
        ...(scored ? [typeof aspect.score === 'number' ? String(aspect.score) : '-'] : []),
      ]),
      none: 'No quality recorded yet; run quality:record on the default branch.',
    }),
    scored ? undefined : 'Aspect scores over time appear here once they are recorded.',
  );
}

function worst(aspect: Aspect): string {
  const statuses = aspect.indicators.map((indicator) => indicator.status ?? 'ok');
  return statuses.reduce((a, b) => (severity.indexOf(b) > severity.indexOf(a) ? b : a), 'ok');
}

/** The hottest files: complexity times churn. */
export function hotspotsSection(read: Read<StatusView>, { repo, links } = unlinked): Html {
  const hotspots = read.ok ? read.result.hotspots : [];
  const ref = (read.ok && read.result.quality.commit) || 'HEAD';
  const top = Math.max(1, ...hotspots.map((hotspot) => hotspot.score));
  return section(
    'Hotspots',
    hotspots.length === 0
      ? empty('No hotspots: the metrics engine has not measured this clone.')
      : table({
          caption: 'Hotspots',
          head: ['Rank', 'File', 'Score', 'Complexity', 'Commits'],
          rows: hotspots.map((hotspot) => [
            String(hotspot.rank),
            fileLink(links, repo, { ref, path: hotspot.path }),
            html`<meter min="0" max="${top}" value="${hotspot.score}" aria-hidden="true"></meter>
              ${hotspot.score}`,
            String(hotspot.complexity),
            String(hotspot.commits),
          ]),
          none: '',
        }),
    'Complexity times commits over the last 180 days.',
  );
}
