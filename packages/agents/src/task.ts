import { taskRecord, type AgentCall, type AgentTaskRecord } from '@tolva/core';
import type { AgentKind, AgentReply, AgentReport, AgentRun, AgentTask } from '@tolva/plugin';
import type { Agent, AgentPrompt, AgentResult } from './agent.ts';
import { firstPrompt } from './agent-prompt.ts';
import { withGuidance, type GuidedAgent } from './guidance.ts';
import { checkReply } from './reply.ts';
import { runOf } from './run.ts';
import { correctionPrompt } from './task-prompt.ts';

/**
 * A report, or a runner failure: a timeout, a crash, or a reply that never fit the schema. Either
 * way it carries the task as the run log keeps it.
 */
export type TaskOutcome<K extends AgentKind = AgentKind> = { task: AgentTaskRecord } & (
  { ok: true; report: AgentReport<K> } | { ok: false; reason: string; run: AgentRun }
);

export interface TaskCall {
  /** The worktree the agent works in. */
  cwd: string;
  clock?: () => number;
}

/** Replies a task gets for one schema correction, never more than the task's rounds. */
export const schemaReplies = 2;

/**
 * Runs a task and returns its report: the prompt is built from layers (`firstPrompt`), the agent's
 * repository and owner guidance included; a reply that breaks the kind's schema goes back to the
 * same session once with the violations, and a reply that still breaks it fails the call.
 * The task's budget bounds the call: past `timeoutMs` it fails, and once `maxCostUsd` is spent no
 * further round starts, so a reply that still needs one fails; a reply that fits is kept.
 */
export async function runTask<K extends AgentKind>(
  agent: GuidedAgent,
  task: AgentTask & { kind: K },
  { cwd, clock = Date.now }: TaskCall,
): Promise<TaskOutcome<K>> {
  const guided = withGuidance(task, agent.guidance);
  const call = { agent, task: guided, clock, started: clock() };
  const { prompt, layers } = firstPrompt(agent, guided, cwd);
  const outcome = await attempt(call, prompt, []);
  return { task: taskRecord(guided, layers), ...outcome };
}

/** The call as the run log keeps it: the task, the report's status or `failed`, and its checks. */
export function callOf(outcome: TaskOutcome, checks?: AgentCall['checks']): AgentCall {
  const ended = outcome.ok
    ? { outcome: outcome.report.status }
    : { outcome: 'failed' as const, reason: outcome.reason };
  return { task: outcome.task, ...ended, ...(checks && { checks }) };
}

type Attempted<K extends AgentKind> =
  { ok: true; report: AgentReport<K> } | { ok: false; reason: string; run: AgentRun };

interface Call<K extends AgentKind> {
  agent: Agent;
  task: AgentTask & { kind: K };
  clock: () => number;
  started: number;
}

async function attempt<K extends AgentKind>(
  call: Call<K>,
  prompt: AgentPrompt,
  earlier: AgentResult[],
): Promise<Attempted<K>> {
  const result = await call.agent.run({ ...prompt, ...remaining(call) });
  const results = [...earlier, result];
  const elapsed = call.clock() - call.started;
  const run = () => runOf(call.agent.name, results, elapsed);
  const failed = (reason: string): Attempted<K> => ({ ok: false, reason, run: run() });
  const late = overTime(call.task.budget, elapsed);
  if (late) return failed(result.ok ? late : `${late}: ${result.error ?? 'the agent failed'}`);
  if (!result.ok) return failed(result.error ?? 'the agent failed');
  const checked = checkReply(call.task.kind, result.message);
  if ('reply' in checked) return { ok: true, report: reportOf(call.task, checked.reply, run()) };
  const stop = lastRound(call, results);
  if (stop) return failed(`${stop}: ${checked.violations}`);
  return attempt(call, followUp(prompt, result, checked.violations), results);
}

/** Why no further round may start: the round limit, or the cost budget already spent. */
function lastRound<K extends AgentKind>(call: Call<K>, results: AgentResult[]) {
  if (results.length >= Math.min(call.task.rounds, schemaReplies))
    return `the reply did not match the schema after ${results.length} rounds`;
  return overCost(call.task.budget, results);
}

function remaining<K extends AgentKind>({ task, clock, started }: Call<K>) {
  const { timeoutMs } = task.budget;
  return timeoutMs === undefined ? {} : { timeoutMs: Math.max(1, timeoutMs - (clock() - started)) };
}

/** The time budget's reason once the call has used it up, measured on the call's clock. */
function overTime({ timeoutMs }: AgentTask['budget'], elapsed: number) {
  if (timeoutMs === undefined || elapsed < timeoutMs) return undefined;
  return `over the time budget of ${timeoutMs} ms`;
}

function overCost(budget: AgentTask['budget'], results: AgentResult[]) {
  const { maxCostUsd } = budget;
  const spent = runOf('', results, 0).usage.costUsd ?? 0;
  if (maxCostUsd === undefined || spent < maxCostUsd) return undefined;
  return `$${spent.toFixed(2)} spent of the cost budget of $${maxCostUsd} before another round`;
}

function followUp(prompt: AgentPrompt, previous: AgentResult, violations: string): AgentPrompt {
  const correction = correctionPrompt(violations);
  if (previous.session) return { ...prompt, session: previous.session, prompt: correction };
  const earlier = `${prompt.prompt}\n\nYour previous reply was:\n${previous.message.slice(0, 4000)}`;
  return { ...prompt, prompt: `${earlier}\n\n${correction}` };
}

function reportOf<K extends AgentKind>(
  task: AgentTask & { kind: K },
  reply: AgentReply<K>,
  run: AgentRun,
): AgentReport<K> {
  return { schema: 'tolva.agent-report/v1', task: { id: task.id, kind: task.kind }, ...reply, run };
}
