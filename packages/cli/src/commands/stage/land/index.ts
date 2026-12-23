import { writeEffect, type Action, type Effect } from '@tolva/core';
import { slugOf, type PullRequestDetails } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { basePolicy } from '@tolva/runtime/config/policy.ts';
import { originForge } from '@tolva/runtime/forge/forge.ts';
import { reconcileOnce, type PassRecord } from '@tolva/runtime/stage/reconcile.ts';
import { readLand, type LandSnapshot } from './snapshot.ts';
import { decideLandStep, stepOf, type LandStep } from './steps.ts';
import { writeAccess } from '@tolva/runtime/writer/access.ts';
import { landWrites } from './writes.ts';
import { closedBy, closedEvents } from './close.ts';
import { throwFailure, type Writer } from '@tolva/runtime/writer/writer.ts';
import { pullSubject, withSubjectLock } from '@tolva/runtime/locks/subject.ts';
import { commandSpecs } from '../../../command-specs.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';

export type { ForgeFactory };

export interface LandResult {
  number: number;
  head: string;
  step: LandStep;
  rule: number | null;
  /** Who sent the pull request and the labels it carried, for what waits for a person. */
  origin?: string;
  labels?: readonly string[];
  /** The pull request this one waits behind in the merge train, while it is `queued`. */
  ahead?: number;
  merged?: string;
  error?: string;
  /** The reconcile pass: snapshot digest, outcome, and why. */
  pass?: { digest: string; outcome: PassRecord<unknown>['outcome']; reason: string };
}

export function landCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<LandResult> = {
    ...commandSpecs['stage:land'],
    run: (ctx) =>
      withSubjectLock(ctx.env, pullSubject(ctx.positionals[0]), forgeFor, (locked) =>
        land(ctx, locked),
      ),
    render: renderLand,
  };
  return command;
}

async function land(context: CommandContext, forgeFor: ForgeFactory) {
  const number = Number(context.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:land <pull request number>');
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await basePolicy(context, (await tolva.pullRequest(number)).baseRef);
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  let seen: LandSnapshot | undefined;
  const pass = await reconcileOnce<LandSnapshot, Applied>({
    read: async () => (seen = await readLand(ctx, forge, number)),
    decide: decideLandStep,
    apply: async (action, current) => {
      const applied = await act(writer, current.pull, action);
      return recorded(ctx, slugOf(forge.repo), { pull: current.pull, action, applied });
    },
    dryRun: ctx.dryRun,
  });
  return outcomeOf(number, seen, pass);
}

/** A change Land closed goes into the run log, so Improve cools it down and Learn reads why. */
function recorded(
  ctx: CommandContext,
  repo: string,
  { pull, action, applied }: { pull: PullRequestDetails; action: Action; applied: Applied },
): Applied {
  if (!applied.closed) return applied;
  closedEvents(repo, pull, closedBy(action)).forEach(ctx.events.record);
  return applied;
}

interface Applied {
  effects: Effect[];
  merged?: string;
  error?: string;
  closed?: boolean;
}

function outcomeOf(number: number, snapshot: LandSnapshot | undefined, pass: PassRecord<Applied>) {
  const step = snapshot ? stepOf(snapshot) : { state: 'pending' as const, reason: pass.reason };
  const shown: LandStep = snapshot?.held
    ? { state: 'held', reason: snapshot.held }
    : pass.outcome === 'stale'
      ? { ...step, reason: `stale: ${pass.reason}` }
      : step;
  const result: LandResult = {
    number,
    head: snapshot?.head ?? '',
    step: shown,
    rule: snapshot?.rule ?? null,
    ...(snapshot?.origin && { origin: snapshot.origin }),
    ...(snapshot && { labels: snapshot.labels }),
    ...(shown.state === 'queued' && snapshot?.ahead !== undefined && { ahead: snapshot.ahead }),
    pass: { digest: pass.digest, outcome: pass.outcome, reason: pass.reason },
    ...(pass.result?.merged !== undefined && { merged: pass.result.merged }),
    ...(pass.result?.error !== undefined && { error: pass.result.error }),
  };
  const exitCode = pass.result?.merged
    ? exitCodes.ok
    : pass.result?.error
      ? exitCodes.negative
      : exitCodes.waiting;
  return { result, effects: pass.result?.effects ?? [], exitCode };
}

async function act(writer: Writer, pull: PullRequestDetails, action: Action): Promise<Applied> {
  const records = await writer.write(landWrites(pull, action));
  throwFailure(records);
  const effects = records.map(writeEffect);
  const merge = records.find((record) => record.write.kind === 'merge');
  if (merge?.outcome === 'failed') return { effects, error: merge.reason ?? '' };
  if (merge?.outcome === 'applied') return { effects, merged: merge.ref ?? '' };
  const closed = records.some((r) => r.write.kind === 'pull-close' && r.outcome === 'applied');
  return { effects, ...(closed && { closed }) };
}

function renderLand(result: LandResult): string {
  const head = `#${result.number} @ ${result.head.slice(0, 7)}: ${result.step.state} (${result.step.reason})`;
  if (result.error) return `${head}\nMerge failed: ${result.error}`;
  return result.merged ? `${head}\nMerged as ${result.merged.slice(0, 7)}` : head;
}
