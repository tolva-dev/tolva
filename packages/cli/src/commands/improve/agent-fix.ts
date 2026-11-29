import { defaultRounds, type Agent, type AgentTask } from '@tolva/agents';
import type { Module } from '@tolva/core';
import type { CommandContext } from '../../command.ts';
import { enforceScope, type EditScope } from '../../edit-scope.ts';
import { signalsIn } from '../fix/index.ts';
import { runTests, tampering } from '../revise/agent-repair.ts';
import type { Candidate } from './select.ts';

export type FixOutcome =
  | { ok: true; resolved: string[]; files: string[] }
  | { ok: false; outcome: 'unfixed' | 'refused'; detail: string };

interface FixContext {
  ctx: CommandContext;
  modules: Module[];
  agent: Agent;
  test: string | undefined;
}

/** Up to two rounds: the second tells the same session which findings are left. */
export async function fixByAgent(
  path: string,
  candidate: Candidate,
  context: FixContext,
): Promise<FixOutcome> {
  const scope = scopeOf(candidate, context.modules);
  return attemptFix(
    path,
    candidate,
    context,
    scope,
    { cwd: path, prompt: agentBrief(candidate, scope), mode: 'write' },
    1,
  );
}

async function attemptFix(
  path: string,
  candidate: Candidate,
  context: FixContext,
  scope: EditScope,
  task: AgentTask,
  round: number,
): Promise<FixOutcome> {
  const result = await context.agent.run(task);
  if (!result.ok)
    return { ok: false, outcome: 'unfixed', detail: result.error ?? 'the agent failed' };
  const outcome = await checkFix(path, candidate, context, scope);
  if (outcome.ok || round >= defaultRounds || !result.session || !('remaining' in outcome))
    return withoutRemaining(outcome);
  const prompt = `These findings are still there after your change:\n${outcome.remaining.join('\n')}\nFix them within the same limits.`;
  return attemptFix(
    path,
    candidate,
    context,
    scope,
    { ...task, session: result.session, prompt },
    round + 1,
  );
}

type Checked = FixOutcome | { ok: false; outcome: 'unfixed'; detail: string; remaining: string[] };

async function checkFix(
  path: string,
  candidate: Candidate,
  context: FixContext,
  scope: EditScope,
): Promise<Checked> {
  const { kept: files, reverted } = await enforceScope(path, scope);
  if (files.length === 0) {
    const detail =
      reverted.length > 0
        ? `the agent changed only files outside its scope (${reverted.join(', ')})`
        : 'the agent changed nothing';
    return { ok: false, outcome: 'unfixed', detail };
  }
  const weakened = await tampering(path);
  if (weakened)
    return { ok: false, outcome: 'refused', detail: `the change weakens tests (${weakened})` };
  const remaining = new Set(
    (await signalsIn(path, context.ctx, context.modules)).map((s) => s.fingerprint),
  );
  const resolved = candidate.signals.map((s) => s.fingerprint).filter((id) => !remaining.has(id));
  if (resolved.length === 0) {
    const left = candidate.signals.filter((s) => remaining.has(s.fingerprint)).map(describeSignal);
    return {
      ok: false,
      outcome: 'unfixed',
      detail: 'no signal was resolved by the agent',
      remaining: left,
    };
  }
  if (context.test && !(await runTests(path, context.test)).ok)
    return { ok: false, outcome: 'unfixed', detail: 'the tests fail after the agent’s change' };
  return { ok: true, resolved, files };
}

function withoutRemaining(outcome: Checked): FixOutcome {
  if (outcome.ok || !('remaining' in outcome)) return outcome;
  return { ok: false, outcome: outcome.outcome, detail: outcome.detail };
}

function describeSignal(signal: Candidate['signals'][number]): string {
  const where = signal.location
    ? `${signal.location.path}:${signal.location.startLine ?? 1}`
    : signal.target.id;
  return `- ${where}: ${signal.message}`;
}

function scopeOf(candidate: Candidate, modules: Module[]): EditScope {
  const rule = modules.flatMap((module) => module.rules).find((each) => each.id === candidate.rule);
  const subjects = candidate.signals.flatMap((signal) =>
    signal.location ? [signal.location.path] : [],
  );
  return { subjects: [...new Set(subjects)], edits: rule?.edits ?? [] };
}

export function agentBrief(
  candidate: Candidate,
  scope: EditScope = { subjects: [], edits: [] },
): string {
  const signals = candidate.signals.map((signal) => {
    const where = signal.location
      ? `${signal.location.path}:${signal.location.startLine ?? 1}`
      : signal.target.id;
    return `- ${where}: ${signal.message}`;
  });
  return [
    `This repository (the current directory) has these findings of the rule ${candidate.rule}`,
    `(${candidate.summary}):`,
    ...signals,
    '',
    candidate.brief ?? '',
    '',
    `Change only ${[...scope.subjects, ...scope.edits].join(', ') || 'the files above'}; anything else is reverted.`,
    'Fix only these findings, with the smallest change that keeps the behavior the same. Do not',
    'remove assertions, skip tests, or touch unrelated files. You cannot run commands; read the code.',
  ].join('\n');
}
