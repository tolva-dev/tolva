import {
  buildTask,
  callOf,
  runTask,
  type Agent,
  type AgentTask,
  type TaskOutcome,
} from '@tolva/agents';
import {
  agentTaskEvents,
  isPermutation,
  rankDigest,
  renderReport,
  repositorySubject,
  type EventDraft,
  type RankCandidate,
  type RankFact,
  type RankUse,
} from '@tolva/core';
import type { CommandContext } from '../cli/command.ts';
import { dailyBudgetLimit, taskBudget } from '../limits/budget.ts';
import { rankAttachments, rankPrompt } from './prompt.ts';

/** One list code built for a model to reorder, and what it is for. */
export interface RankRequest {
  use: RankUse;
  repo: string;
  /** The commit the candidates were found on. */
  version: string;
  purpose: string;
  candidates: RankCandidate[];
}

export interface RankContext {
  ctx: Pick<CommandContext, 'config' | 'events'>;
  agent: Agent | undefined;
  cwd: string;
}

const work = 'rank';

/**
 * The order recorded for this exact input, read back as a fact; without one, a single `rank` call
 * under its own budget whose valid result is recorded first. Any failure (no agent, budget spent,
 * a timeout, `blocked`, an order that is not exactly the input ids) gives nothing, and the
 * deterministic order stands.
 */
export async function rankFact(
  request: RankRequest,
  context: RankContext,
): Promise<RankFact | undefined> {
  const digest = rankDigest(request.use, request.purpose, request.candidates);
  const recorded = recordedRank(context, request.repo, digest);
  if (recorded) return recorded;
  const { agent } = context;
  if (!agent || dailyBudgetLimit(context.ctx, { repo: request.repo, work })) return undefined;
  const order = await askRank(agent, request, context).catch(() => undefined);
  if (!order) return undefined;
  context.ctx.events.record(resultEvent(request, digest, order));
  return recordedRank(context, request.repo, digest) ?? { digest, order: order.order };
}

function recordedRank(context: RankContext, repo: string, digest: string): RankFact | undefined {
  const events = context.ctx.events.query({ repo, kind: 'rank/result', limit: 200 });
  const found = events.find(
    (event) => event.kind === 'rank/result' && event.payload.digest === digest,
  );
  return found?.kind === 'rank/result' ? { digest, order: found.payload.order } : undefined;
}

type Order = { order: string[]; reasons: { id: string; reason: string }[] };

async function askRank(agent: Agent, request: RankRequest, context: RankContext) {
  const task = rankTask(request, taskBudget(context.ctx, 'rank', { repo: request.repo, work }));
  const outcome = await runTask(agent, task, { cwd: context.cwd });
  callEvents(request, outcome).forEach(context.ctx.events.record);
  return validOrder(request, outcome);
}

/** The `rank` task for one list: stable instructions per use, the list itself attached. */
export function rankTask(request: RankRequest, budget: AgentTask['budget'] = {}) {
  return buildTask('rank', {
    goal: 'Order the candidates by what serves the purpose most.',
    instructions: rankPrompt(request.use),
    context: {
      repository: request.repo,
      head: request.version,
      attachments: rankAttachments(request),
    },
    budget,
  });
}

function validOrder(request: RankRequest, outcome: TaskOutcome<'rank'>): Order | undefined {
  if (!outcome.ok || outcome.report.status === 'blocked') return undefined;
  const { result } = renderReport(outcome.report);
  const ids = request.candidates.map((candidate) => candidate.id);
  return isPermutation(ids, result.order) ? result : undefined;
}

function where(request: RankRequest) {
  return { repo: request.repo, subject: repositorySubject, version: request.version };
}

function callEvents(request: RankRequest, outcome: TaskOutcome<'rank'>): EventDraft[] {
  const run = outcome.ok ? outcome.report.run : outcome.run;
  const report: EventDraft = {
    ...where(request),
    kind: 'agent/report',
    payload: {
      stage: work,
      agent: run.agent,
      outcome: outcome.ok ? 'ran' : 'failed',
      ...(!outcome.ok && { reason: outcome.reason }),
      usage: { calls: run.rounds, ...run.usage },
      tasks: [outcome.task.id],
      ...(outcome.ok && { reports: [outcome.report] }),
    },
  };
  return [...agentTaskEvents({ ...where(request), stage: work }, [callOf(outcome)]), report];
}

function resultEvent(request: RankRequest, digest: string, order: Order): EventDraft {
  return {
    ...where(request),
    kind: 'rank/result',
    payload: { use: request.use, digest, order: order.order, reasons: order.reasons },
  };
}
