import { runTask, type Agent } from '@tolva/agents';
import { renderReport, revisionOf, type RunEvent, type WorkType } from '@tolva/core';
import type { AgentsFor } from '../../../../runtime/agents.ts';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { intentRules } from '../../../../runtime/config/intents.ts';
import { taskBudget } from '../../../../runtime/limits/budget.ts';
import type { JudgedType } from '../../../../runtime/recipes/classify.ts';
import { classifyTask } from '../../../../runtime/recipes/classify-task.ts';
import { judgmentEvents } from '../../../../runtime/stage/judgment-events.ts';
import { verdictOf } from '../../build/implement-judge.ts';

/** The stage `classify-work` calls on pull requests are recorded and budgeted under. */
export const pullClassifyStage = 'pull-classify';

/** A person's pull request whose text a `classify-work` call may read. */
export interface PullText {
  ctx: CommandContext;
  repo: string;
  number: number;
  head: string;
  text: { title: string; body: string };
  /** The owner's agents; none in CI, where no model is called. */
  agentsFor?: AgentsFor | undefined;
}

/** Pure: what a judgment on a pull request is bound to: its title and body. */
export function textDigest({ title, body }: PullText['text']): string {
  return revisionOf(`${title}\n\n${body}`).slice(0, 12);
}

/**
 * The work type a `classify-work` call picks for a pull request among the candidates; a type judged
 * before on the same title and body is reused rather than asked again.
 */
export async function judgePullType(
  input: PullText,
  candidates: readonly WorkType[],
): Promise<JudgedType | undefined> {
  const before = judgedBefore(input);
  if (before) return before;
  const agent = agentOf(input);
  return agent && judgeWith(input, agent, candidates);
}

async function judgeWith(input: PullText, agent: Agent, candidates: readonly WorkType[]) {
  const { ctx, repo, number, head } = input;
  const budget = taskBudget(ctx, 'classify-work', { repo, work: pullClassifyStage });
  const work = { number, ...input.text };
  const task = classifyTask(work, candidates, { repository: repo, head }, budget);
  const outcome = await runTask(agent, task, { cwd: ctx.cwd });
  const where = { repo, number, subject: 'pull' as const, version: head, stage: pullClassifyStage };
  const verdict = verdictOf(outcome);
  judgmentEvents(where, outcome, verdict, intentRules(ctx.config)).forEach(ctx.events.record);
  return verdict.ok && outcome.ok ? renderReport(outcome.report).result : undefined;
}

function agentOf({ ctx, agentsFor }: PullText): Agent | undefined {
  try {
    return agentsFor?.(ctx).reviewer;
  } catch {
    return undefined;
  }
}

function judgedBefore({ ctx, repo, number, text }: PullText): JudgedType | undefined {
  const query = { repo, kind: 'work/classified' as const, subject: `pull/${number}`, limit: 50 };
  const digest = textDigest(text);
  const event = ctx.events
    .query(query)
    .find(
      (each): each is Extract<RunEvent, { kind: 'work/classified' }> =>
        each.kind === 'work/classified' &&
        each.payload.source === 'judgment' &&
        each.payload.digest === digest,
    );
  return event && { workType: event.payload.workType, reason: event.payload.reason };
}
