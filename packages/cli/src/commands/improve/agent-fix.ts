import type { Agent } from '@tolva/agents';
import type { Module } from '@tolva/core';
import type { CommandContext } from '../../command.ts';
import { enforceScope, type EditScope } from '../../edit-scope.ts';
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
  const scope = scopeOf(candidate, context.modules);
  const failed = await askAgent(context.agent, path, agentBrief(candidate, scope));
  if (failed) return { ok: false, outcome: 'unfixed', detail: failed };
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
  if (resolved.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'no signal was resolved by the agent' };
  if (context.test && !(await runTests(path, context.test)).ok)
    return { ok: false, outcome: 'unfixed', detail: 'the tests fail after the agent’s change' };
  return { ok: true, resolved, files };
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
