import type { EditCheck, RunProcess } from '@tolva/agents';
import type { IsTestFile, Module } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import type { SignalProbe } from '../../../runtime/recipes/attempts/signals.ts';
import { withDependencies } from '../../../runtime/git/dependencies.ts';
import { git } from '../../../runtime/git/git.ts';
import { signalsIn } from '../../quality/fix/index.ts';
import { tampering } from '../revise/agent-repair.ts';
import { failingTests, settle, testsOf, type Checked, type Fixed } from './fix-outcome.ts';
import { remeasuredCheck } from './remeasure-check.ts';
import type { Candidate } from './select.ts';

export type { Fixed } from './fix-outcome.ts';

export interface CheckContext {
  ctx: CommandContext;
  modules: Module[];
  test: string | undefined;
  isTest: IsTestFile;
  /** Runs ecosystem commands that re-measure a CI artifact; the real process runner when omitted. */
  run?: RunProcess | undefined;
}

/**
 * The checks after an agent's fix: it changed something, only what the rule allows, weakened no
 * test, resolved a signal, and the tests pass.
 */
export async function checkFix(
  path: string,
  candidate: Candidate,
  context: CheckContext,
): Promise<EditCheck<Fixed>> {
  const files = await changedFiles(path);
  if (files.length === 0) return { ok: false, detail: 'the agent changed nothing' };
  const refusal = await refusalOf(path, files, candidate, context.isTest);
  if (refusal) return { ok: false, refused: true, detail: refusal };
  const artifact = candidate.policy?.remeasure;
  const checked = artifact
    ? await remeasuredCheck(path, candidate, artifact, context)
    : await rerunCheck(path, candidate, context);
  return checked.ok ? { ...checked, value: { ...checked.value, files } } : checked;
}

/** The signals the repository's checks find in a tree, by fingerprint: what best-of-N ranks by. */
export function signalProbe(ctx: CommandContext, modules: Module[]): SignalProbe {
  return async (path) => (await signalsIn(path, ctx, modules)).map((each) => each.fingerprint);
}

export async function changedFiles(path: string): Promise<string[]> {
  const status = await git(path, ['status', '--porcelain', '--untracked-files=all']);
  return status
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3));
}

async function refusalOf(
  path: string,
  files: readonly string[],
  candidate: Candidate,
  isTest: IsTestFile,
): Promise<string | undefined> {
  const outside = candidate.policy?.changes === 'tests' ? files.filter((f) => !isTest(f)) : [];
  if (outside.length > 0) return `the fix may change only test files (${outside.join(', ')})`;
  const weakened = await tampering(path, isTest);
  return weakened && `the change weakens tests (${weakened})`;
}

async function rerunCheck(
  path: string,
  candidate: Candidate,
  context: CheckContext,
): Promise<Checked> {
  return withDependencies(context.ctx.cwd, path, () => measuredCheck(path, candidate, context));
}

async function measuredCheck(
  path: string,
  candidate: Candidate,
  context: CheckContext,
): Promise<Checked> {
  const found = await signalsIn(path, context.ctx, context.modules);
  const { resolved, left } = settle(candidate, found);
  if (resolved.length === 0)
    return { ok: false, detail: 'no signal was resolved by the agent', left };
  const tests = await testsOf(path, context.test);
  if (!tests.ok) return failingTests(tests.output);
  return { ok: true, value: { resolved }, left };
}
