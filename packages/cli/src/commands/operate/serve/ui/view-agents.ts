import type { OwnerConfig } from '@tolva/runtime/config/config.ts';
import { html, type Html } from './html.ts';
import { configPart } from './config-tree.ts';
import { empty, section, stats } from './parts.ts';
import { readCommand } from './read.ts';
import type { SchedulerStatus } from './queue-status.ts';
import { windowsSection } from './subscription-parts.ts';
import type { View } from './view.ts';

/** The agents tolva runs, in order, with the plans they report and the limits and budget set for them. */
export const agentsView: View = {
  path: '/settings/agents',
  label: 'Agents and plans',
  scope: 'settings',
  async render({ ctx }) {
    const status = await readCommand<SchedulerStatus>(ctx, ['operate:status']);
    const agents = ctx.config.owner?.agents ?? {};
    const windows = status.ok ? (status.result.subscription ?? []) : [];
    return {
      title: 'Agents and plans',
      lede: 'Which agent CLIs tolva runs and in what order, the subscription windows they report, and the limits set for them.',
      body: html`${agentStats(agents)}
      ${windows.length > 0 ? windowsSection(windows) : section('Subscription windows', empty('No plan window reported yet; one appears after an agent CLI reports its rate-limit windows.'))}
      ${configPart('Limits', agents.limits, 'No agent limit set; agents run until their plan stops them.', 'Shares of each plan window above which tolva starts no new agent work.')}
      ${configPart('Budget', agents.budget, 'No agent budget set in the owner config.')}
      ${configPart('Recipes', ctx.config.owner?.recipes, 'No owner recipe settings; each repository’s own apply.', 'Per work type; owner limits only lower a repository’s.')}`,
    };
  },
};

type Agents = NonNullable<OwnerConfig['agents']>;

function agentStats(agents: Agents): Html {
  return stats([
    ['Order', agents.order?.length ? agents.order.join(' → ') : 'default'],
    ['Environment passed', agents.env?.length ? agents.env.join(', ') : 'none'],
    ['Guidance', agents.guidance ? 'set' : 'none'],
  ]);
}
