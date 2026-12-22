import { configPart } from './config-tree.ts';
import { budgetsSection, daemonSections } from './daemon-status.ts';
import { html, type Html } from './html.ts';
import { notice } from './parts.ts';
import { isScheduler, type SchedulerStatus } from './queue-status.ts';
import { readCommand, type Read } from './read.ts';
import { windowsSection } from './subscription-parts.ts';
import type { View } from './view.ts';

/** Budgets spent against their limits, plan windows, and the limits the owner config sets. */
export const limitsView: View = {
  path: '/settings/limits',
  label: 'Limits and budgets',
  scope: 'settings',
  async render({ ctx }) {
    const read = await readCommand<SchedulerStatus>(ctx, ['operate:status']);
    const owner = ctx.config.owner;
    const limits = {
      ...(owner?.scheduler && { scheduler: owner.scheduler }),
      ...(owner?.agents?.budget && { 'agents.budget': owner.agents.budget }),
      ...(owner?.writes && { writes: owner.writes }),
    };
    return {
      title: 'Limits and budgets',
      lede: 'What tolva has spent against each limit, and the machine-wide limits the owner config sets.',
      body: html`${withStatus(read, (status) => html`${budgetsSection(status)}${windowsSection(status.subscription ?? [])}`)}
      ${configPart('Configured limits', limits, 'No limit set in the owner config; the defaults apply.')}`,
      refresh: 60,
    };
  },
};

/** The daemon on this machine: its state, loops, and forge quota. */
export const daemonView: View = {
  path: '/settings/daemon',
  label: 'Daemon',
  scope: 'settings',
  async render({ ctx }) {
    const read = await readCommand<SchedulerStatus>(ctx, ['operate:status']);
    return {
      title: 'Daemon',
      lede: 'The operate:daemon process on this machine, as its last heartbeat reported it.',
      body: withStatus(read, (status) => daemonSections(status.daemon)),
      refresh: 30,
    };
  },
};

function withStatus(read: Read<SchedulerStatus>, shown: (status: SchedulerStatus) => Html): Html {
  if (!read.ok) return notice(`Could not read the daemon's status: ${read.error}`);
  return isScheduler(read.result)
    ? shown(read.result)
    : notice('operate:status answered in a shape this page does not know.');
}
