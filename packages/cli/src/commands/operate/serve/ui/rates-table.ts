import type { RateRow } from '@tolva/core';
import type { RatesView } from '../../rates/index.ts';
import { html, type Html } from './html.ts';
import { notice, section, table } from './parts.ts';
import type { Read } from './read.ts';
import { percent } from './job-stats.ts';

/** Pull request outcomes per repository, origin, and rule: counts, then the rates trust reads. */
export function ratesSection(read: Read<RatesView>, repo?: string): Html {
  const where = repo ? [] : ['Repository'];
  const intro =
    'Merge: merged of merged or closed. Revert: reverted of merged. Override: verdicts a person overturned. Accept: decisions answered with accept.';
  if (!read.ok)
    return section(
      'Pull request outcomes',
      notice(`Could not read the rates: ${read.error}`),
      intro,
    );
  return section(
    'Pull request outcomes',
    table({
      caption: 'Pull request outcomes',
      head: [
        ...where,
        'Origin',
        'Rule',
        'Opened',
        'Merged',
        'Closed',
        'Reverted',
        'Merge',
        'Revert',
        'Override',
        'Accept',
      ],
      rows: read.result.rows.map((row: RateRow) => [
        ...(repo ? [] : [row.repo]),
        row.origin,
        row.rule ? html`<code>${row.rule}</code>` : '-',
        row.opened,
        row.merged,
        row.closed,
        row.reverted,
        percent(row.mergeRate),
        percent(row.revertRate),
        percent(row.overrideRate),
        percent(row.acceptRate),
      ]),
      none: 'No pull request outcome recorded in this window.',
    }),
    intro,
  );
}
