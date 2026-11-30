import { defaultTaskRounds, type Agent, type AgentPrompt } from '@tolva/agents';
import type { IsTestFile, Module } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { signalsIn } from '../../quality/fix/index.ts';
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
  isTest: IsTestFile;
}

/** Up to two rounds: the second tells the same session which findings are left. */
export async function fixByAgent(
  path: string,
  candidate: Candidate,
  context: FixContext,
): Promise<FixOutcome> {
  return attemptFix(
    path,
    candidate,
    context,
    { cwd: path, prompt: agentBrief(candidate), mode: 'write' },
    1,
  );
}

async function attemptFix(
  path: string,
  candidate: Candidate,
  context: FixContext,
  task: AgentPrompt,
  round: number,
): Promise<FixOutcome> {
  const result = await context.agent.run(task);
  if (!result.ok)
    return { ok: false, outcome: 'unfixed', detail: result.error ?? 'the agent failed' };
  const outcome = await checkFix(path, candidate, context);
  if (outcome.ok || round >= defaultTaskRounds || !result.session || !('remaining' in outcome))
    return withoutRemaining(outcome);
  const prompt = `These findings are still there after your change:\n${outcome.remaining.join('\n')}\nFix them within the same limits.`;
  return attemptFix(
    path,
    candidate,
    context,
    { ...task, session: result.session, prompt },
    round + 1,
  );
}

type Checked = FixOutcome | { ok: false; outcome: 'unfixed'; detail: string; remaining: string[] };

async function checkFix(path: string, candidate: Candidate, context: FixContext): Promise<Checked> {
  const files = await changedFiles(path);
  if (files.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'the agent changed nothing' };
  const weakened = await tampering(path, context.isTest);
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

export function agentBrief(candidate: Candidate): string {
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
    'Fix only these findings, with the smallest change that keeps the behavior the same. Do not',
    'remove assertions, skip tests, or touch unrelated files. You cannot run commands; read the code.',
  ].join('\n');
}

async function changedFiles(path: string): Promise<string[]> {
  const status = await git(path, ['status', '--porcelain', '--untracked-files=all']);
  return status
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3));
}
