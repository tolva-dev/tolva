import { runTask, type Agent, type TaskOutcome } from '@tolva/agents';
import { renderReport, type IntentJudgment, type VerifyOutcome } from '@tolva/core';
import { taskAgent, type AgentsFor } from '../../../../runtime/agents.ts';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { intentRules } from '../../../../runtime/config/intents.ts';
import { dailyBudgetLimit, taskBudget } from '../../../../runtime/limits/budget.ts';
import { withinWork } from '../../../../runtime/limits/work.ts';
import { withWorkType, type RecipeSettings } from '../../../../runtime/recipes/settings.ts';
import { judgmentEvents } from '../../../../runtime/stage/judgment-events.ts';
import { asksIntent, priorIntent, type IntentWhere } from './ask.ts';
import { intentTask, type IntentInput } from './task.ts';

/** The stage `judge-tradeoff` calls are recorded and budgeted under, as Verify's other calls. */
export const intentWork = 'verify';

export interface IntentSources {
  where: IntentWhere;
  pull: IntentInput['pull'];
  agentsFor: AgentsFor;
  settings?: RecipeSettings | undefined;
}

/**
 * The outcome with what a bounded `judge-tradeoff` call said of its neutral trade-off, when one is
 * asked (`asksIntent`) and the day's budget allows it. Evidence only: no number or effect changes.
 */
export async function withIntent(
  ctx: CommandContext,
  outcome: VerifyOutcome,
  sources: IntentSources,
): Promise<VerifyOutcome> {
  const { tradeoff } = outcome;
  const policy = ctx.config.repo?.verify?.tradeoff;
  if (!asksIntent(tradeoff, policy, sources.settings, ctx.values.ci === true)) return outcome;
  const intent =
    priorIntent(ctx.events.query, sources.where) ??
    (await judgeIntent(ctx, { pull: sources.pull, tradeoff }, sources));
  return intent ? { ...outcome, tradeoff: { ...tradeoff, intent } } : outcome;
}

async function judgeIntent(
  ctx: CommandContext,
  input: Omit<IntentInput, 'workType'>,
  sources: IntentSources,
): Promise<IntentJudgment | undefined> {
  const { where, settings } = sources;
  const scope = { repo: where.repo, work: intentWork };
  const agent = pickedAgent(ctx, sources);
  if (!agent || dailyBudgetLimit(ctx, scope)) return undefined;
  const budget = withinWork(taskBudget(ctx, 'judge-tradeoff', scope), settings?.budget ?? {});
  const task = intentTask(
    { ...input, workType: settings?.workType },
    { repository: where.repo, head: where.head, budget },
  );
  const outcome = await runTask(agent, withWorkType(task, settings), { cwd: ctx.cwd });
  record(ctx, where, outcome);
  return judgmentOf(outcome, agent.name);
}

function pickedAgent(ctx: CommandContext, { agentsFor, settings }: IntentSources) {
  try {
    return taskAgent(agentsFor(ctx), settings?.agents['judge-tradeoff']);
  } catch {
    return undefined;
  }
}

type Judged = TaskOutcome<'judge-tradeoff'>;

function record(ctx: CommandContext, where: IntentWhere, outcome: Judged) {
  const at = { repo: where.repo, number: where.pull, subject: 'pull' as const };
  const verdict = outcome.ok
    ? { ok: true as const }
    : { ok: false as const, outcome: 'failed' as const, reason: outcome.reason };
  judgmentEvents(
    { ...at, version: where.head, stage: intentWork },
    outcome,
    verdict,
    intentRules(ctx.config),
  ).forEach(ctx.events.record);
}

function judgmentOf(outcome: Judged, agent: Agent['name']): IntentJudgment | undefined {
  if (!outcome.ok || outcome.report.status !== 'done') return undefined;
  const { justified, reason } = renderReport(outcome.report).result;
  return { justified, reason, agent };
}
