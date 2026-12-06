import type { AgentScope, EventDraft, IsTestFile, RecipeStep } from '@tolva/core';
import { withDependencies } from '../../git/dependencies.ts';
import type { WorkSpend } from '../../limits/work.ts';
import type { Attempt, StepAttempt, StepExecute, StepRun } from '../run.ts';
import type { RecipeSettings } from '../settings.ts';
import { editAttempt } from './choose.ts';
import { climbIn, type HeldTrees } from './climb-run.ts';
import { newSignalCounter, type SignalProbe } from './signals.ts';
import { spentOf } from './strategy.ts';
import { attemptTrees, productDiffLines, type AttemptTrees } from './worktrees.ts';

export interface EditAttemptRun {
  /** The work's worktree, where every step's kept changes end up. */
  path: string;
  /** The commit the work started from. */
  base: string;
  settings: Pick<RecipeSettings, 'attempts'>;
  scope: AgentScope;
  record(event: EventDraft): void;
  /** What the work spent so far over all its steps, and its budget. */
  work: WorkSpend;
  isTest: IsTestFile;
  /** The stage's signal measurement, which best-of-N counts each attempt's new signals with. */
  signals?: SignalProbe | undefined;
  /** The checkout whose installed dependencies each measurement gets, linked for it alone. */
  checkout?: string | undefined;
}

/** The attempt hook of one work's recipe, and where an attempt's binding works. */
export interface EditAttempts {
  attempt: StepAttempt;
  cwd(attempt: Attempt | undefined): Promise<string>;
}

/**
 * Runs each agent step with its task kind's configured strategy, every attempt in its own worktree
 * holding the work so far, and makes the kept attempt the work's before the next step. A step
 * without a strategy runs once in the work's worktree. Every attempt of every step counts against
 * the work's budget; a step that starts with the budget spent fails without a call. Best-of-N
 * counts an attempt's new signals against the work so far with the stage's own measurement; a
 * climb gives each round a fresh worktree of the work so far and keeps every passing round.
 */
export function editAttempts(run: EditAttemptRun): EditAttempts {
  const held: HeldTrees = {};
  const attempt: StepAttempt = async (step, execute) => {
    const spent = run.work.exhausted();
    if (spent && step.type === 'agent')
      return { step: step.id, status: 'failed', detail: spent, evidence: [] };
    const counted: StepExecute = async (each) => counting(run.work, await execute(each));
    const strategy = step.type === 'agent' ? run.settings.attempts[step.taskKind] : undefined;
    if (!strategy || strategy.strategy === 'panel') return counted();
    if (strategy.strategy === 'climb') return climbIn(step, counted, held, run, strategy.rounds);
    const trees = await attemptTrees(run.path, run.base);
    held.trees = trees;
    try {
      return await inTrees(step, counted, trees, run);
    } finally {
      await trees.dispose();
      held.trees = undefined;
    }
  };
  return {
    attempt,
    cwd: async (each) => (each && held.trees ? held.trees.path(each.index) : run.path),
  };
}

async function inTrees(
  step: RecipeStep,
  execute: StepExecute,
  trees: AttemptTrees,
  run: EditAttemptRun,
) {
  const strategy = run.settings.attempts[(step as { taskKind: string }).taskKind];
  const newSignals = newSignalCounter(linkedProbe(run), run.path);
  const measure = async (_run: StepRun, index: number) => {
    const tree = await trees.path(index);
    return {
      newSignals: await newSignals(tree),
      diffLines: await productDiffLines(tree, run.base, run.isTest),
    };
  };
  const budget = (next: { calls: number; costUsd: number }) => run.work.stop(next);
  const kept = await editAttempt(strategy, { ...run, budget, measure })(step, execute);
  await trees.adopt(kept.attempt ?? 0);
  return kept;
}

/** The stage's probe, run with the checkout's dependencies linked in only while it measures. */
function linkedProbe({ signals, checkout }: EditAttemptRun): SignalProbe | undefined {
  if (!signals || !checkout) return signals;
  return (tree) => withDependencies(checkout, tree, () => signals(tree));
}

function counting(work: WorkSpend, run: StepRun): StepRun {
  work.add(spentOf(run));
  return run;
}
