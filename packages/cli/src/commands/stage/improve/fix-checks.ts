import type { EditCheck } from '@tolva/agents';
import type { IsTestFile, Module } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { signalsIn } from '../../quality/fix/index.ts';
import { runTests, tampering } from '../revise/agent-repair.ts';
import { describeSignal } from './fix-task.ts';
import type { Candidate } from './select.ts';

export interface Fixed {
  resolved: string[];
  files: string[];
}

export interface CheckContext {
  ctx: CommandContext;
  modules: Module[];
  test: string | undefined;
  isTest: IsTestFile;
}

const testOutputTail = 8_000;

/** The checks after an agent's fix: it changed something, weakened no test, resolved a signal, and the tests pass. */
export async function checkFix(
  path: string,
  candidate: Candidate,
  context: CheckContext,
): Promise<EditCheck<Fixed>> {
  const files = await changedFiles(path);
  if (files.length === 0) return { ok: false, detail: 'the agent changed nothing' };
  const weakened = await tampering(path, context.isTest);
  if (weakened)
    return { ok: false, refused: true, detail: `the change weakens tests (${weakened})` };
  const remaining = await remainingSignals(path, candidate, context);
  const resolved = candidate.signals
    .map((signal) => signal.fingerprint)
    .filter((fingerprint) => !remaining.some((signal) => signal.fingerprint === fingerprint));
  const left = remaining.length > 0 ? remaining.map(describeSignal).join('\n') : undefined;
  if (resolved.length === 0)
    return { ok: false, detail: 'no signal was resolved by the agent', left };
  const tests = context.test ? await runTests(path, context.test) : { ok: true, output: '' };
  if (!tests.ok)
    return {
      ok: false,
      detail: 'the tests fail after the agent’s change',
      left: tail(tests.output),
    };
  return { ok: true, value: { resolved, files }, left };
}

async function remainingSignals(path: string, candidate: Candidate, context: CheckContext) {
  const found = new Set(
    (await signalsIn(path, context.ctx, context.modules)).map((signal) => signal.fingerprint),
  );
  return candidate.signals.filter((signal) => found.has(signal.fingerprint));
}

export async function changedFiles(path: string): Promise<string[]> {
  const status = await git(path, ['status', '--porcelain', '--untracked-files=all']);
  return status
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3));
}

function tail(output: string): string {
  return `Test output:\n${output.slice(-testOutputTail)}`;
}
