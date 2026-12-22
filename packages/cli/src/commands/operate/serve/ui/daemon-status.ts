import { usd } from '../../usage/format.ts';
import { html, time, type Html } from './html.ts';
import { badge, empty, section, stats, table } from './parts.ts';
import type { Daemon, SchedulerStatus } from './queue-status.ts';

/** The daemon's state, passes, and loops, then the forge quota each credential has left. */
export function daemonSections(daemon: Daemon | null): Html {
  if (!daemon)
    return empty('No daemon has run on this machine; start it with tolva operate:daemon.');
  return html`${stats([
    ['State', badge(daemon.alive ? daemon.state : 'stopped')],
    ['Passes', daemon.passes],
    ['Last pass', time(daemon.lastPassAt)],
    ['Heartbeat', time(daemon.heartbeatAt)],
    ['Errors', daemon.errors],
    ['Process', daemon.pid],
  ])}
  ${section('Loops', daemon.loops.length ? html`<p>${daemon.loops.map((loop, index) => html`${index ? ', ' : ''}<code>${loop}</code>`)}</p>` : empty('No loop runs.'))}
  ${quotaSection(daemon.quotas)}`;
}

function quotaSection(quotas: Daemon['quotas']): Html {
  return section(
    'Forge quota',
    table({
      caption: 'Forge quota',
      head: ['Credential', 'Left', 'Resets'],
      rows: quotas.map((q) => [
        q.key,
        html`<meter min="0" max="${q.limit}" value="${q.remaining}" aria-hidden="true"></meter>
          ${q.remaining} of ${q.limit}`,
        time(q.resetAt),
      ]),
      none: 'No forge quota reported yet.',
    }),
    'Requests each forge credential has left in its rate-limit window.',
  );
}

/** Each model budget's spend this period against its limit. */
export function budgetsSection({ budgets }: SchedulerStatus): Html {
  const of = (spent: string, limit: string | null) =>
    limit === null ? spent : `${spent} of ${limit}`;
  return section(
    'Model budgets',
    table({
      caption: 'Model budgets',
      head: ['Scope', 'Period', 'Calls', 'Metered cost'],
      rows: budgets.map((b) => [
        b.scope,
        b.period === 'month' ? 'this month' : 'today',
        of(String(b.spent.calls), b.limit.calls === null ? null : String(b.limit.calls)),
        of(usd(b.spent.costUsd), b.limit.costUsd === null ? null : usd(b.limit.costUsd)),
      ]),
      none: 'No budget is configured.',
    }),
    'Spend so far this period; tolva admits no new model work past a limit.',
  );
}
