import { href, html, link, type Html } from './html.ts';
import type { TradeoffView } from './overview-tradeoff.ts';
import { badge, empty, notice, section } from './parts.ts';
import type { Read } from './read.ts';

/** The net of the aspects in one line, linking to the trade-off page for the detail. */
export function tradeoffSummary(read: Read<TradeoffView>, repo: string): Html {
  const more = link(href('/tradeoff', { repo }), 'Aspects, payers, and merges');
  if (!read.ok) return section('Trade-off', notice(`No trade-off: ${read.error}`));
  const t = read.result;
  if (t.commits === 0) return section('Trade-off', empty('No recorded history to score.'));
  return section(
    'Trade-off',
    html`<p>
      Net <strong>${t.net > 0 ? `+${t.net}` : t.net}</strong> ${badge(t.class)} over the last
      ${t.commits} recorded commits${t.trend ? html`, trend ${badge(t.trend.heading)}` : ''}.
      ${more}
    </p>`,
  );
}
