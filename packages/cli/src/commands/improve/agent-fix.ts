import type { Agent } from '@tolva/agents';
import type { Module } from '@tolva/core';
import type { CommandContext } from '../../command.ts';
import { git } from '../../git.ts';
import { signalsIn } from '../fix/index.ts';
import { askAgent, runTests, tampering } from '../revise/agent-repair.ts';
import type { Candidate } from './select.ts';

export type FixOutcome =
  | { ok: true; resolved: string[]; files: string[] }
  | { ok: false; outcome: 'unfixed' | 'refused'; detail: string };

export async function fixByAgent(
  path: string,
  candidate: Candidate,
  context: { ctx: CommandContext; modules: Module[]; agent: Agent; test: string | undefined },
): Promise<FixOutcome> {
  const failed = await askAgent(context.agent, path, agentBrief(candidate));
  if (failed) return { ok: false, outcome: 'unfixed', detail: failed };
  const files = await changedFiles(path);
  if (files.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'the agent changed nothing' };
  const weakened = await tampering(path);
  if (weakened)
    return { ok: false, outcome: 'refused', detail: `the change weakens tests (${weakened})` };
  const remaining = new Set(
    (await signalsIn(path, context.ctx, context.modules)).map((s) => s.fingerprint),
  );
  const resolved = candidate.signals.map((s) => s.fingerprint).filter((id) => !remaining.has(id));
  if (resolved.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'no signal was resolved by the agent' };
  if (context.test && !(await runTests(path, context.test)).ok)
    return { ok: false, outcome: 'unfixed', detail: 'the tests fail after the agent’s change' };
  return { ok: true, resolved, files };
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
