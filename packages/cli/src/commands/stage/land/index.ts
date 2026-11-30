import {
  writeEffect,
  type Action,
  type Effect,
  type Write,
  type WriteKind,
  type WriteOf,
} from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { reconcileOnce, type PassRecord } from '../../../runtime/stage/reconcile.ts';
import { readLand, type LandSnapshot } from './snapshot.ts';
import { decideLandStep, stepOf, type LandStep } from './steps.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { throwFailure, type Writer } from '../../../runtime/writer/writer.ts';

export interface LandResult {
  number: number;
  head: string;
  step: LandStep;
  rule: number | null;
  /** The pull request this one waits behind in the merge train, while it is `queued`. */
  ahead?: number;
  merged?: string;
  error?: string;
  /** The reconcile pass: snapshot digest, outcome, and why. */
  pass?: { digest: string; outcome: PassRecord<unknown>['outcome']; reason: string };
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export const needsHumanLabel = 'tolva:needs-human';

export function landCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<LandResult> = {
    name: 'stage:land',
    aliases: ['land'],
    scope: 'forge',
    summary: 'Merge a pull request verified on its current base, as the land rules allow',
    options: {},
    run: (ctx) => land(ctx, forgeFor),
    render: renderLand,
  };
  return command;
}

async function land(context: CommandContext, forgeFor: ForgeFactory) {
  const number = Number(context.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:land <pull request number>');
  const { view: forge, writer } = writeAccess(context, {
    tolva: await forgeFor(context.cwd, context.env),
  });
  const ctx = await basePolicy(context, (await forge.pullRequest(number)).baseRef);
  let seen: LandSnapshot | undefined;
  const pass = await reconcileOnce<LandSnapshot, Applied>({
    read: async () => (seen = await readLand(ctx, forge, number)),
    decide: decideLandStep,
    apply: (action, current) => act(writer, current.pull, action),
    dryRun: ctx.dryRun,
  });
  return outcomeOf(number, seen, pass);
}

interface Applied {
  effects: Effect[];
  merged?: string;
  error?: string;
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
  return { effects };
}

/** The writes an action becomes, each expecting the head and base the action saw. */
function landWrites(pull: PullRequestDetails, action: Action): Write[] {
  const source = { command: 'stage:land', action: action.kind };
  const at = { number: pull.number, head: pull.headSha };
  const write = <K extends WriteKind>(kind: K, payload: WriteOf<K>['payload']) =>
    pullWrite(kind, at, payload, source, action.expected);
  if (action.kind === 'update-base') return [write('update-branch', {})];
  if (action.kind === 'escalate')
    return [
      write('label', { add: [needsHumanLabel], remove: [] }),
      write('summary-comment', {
        marker: 'land',
        body: `tolva cannot land this pull request: ${action.reason}.`,
      }),
    ];
  const title = `Merge pull request #${pull.number} from ${pull.headRef}`;
  return [write('merge', { sha: pull.headSha, title })];
}

function renderLand(result: LandResult): string {
  const head = `#${result.number} @ ${result.head.slice(0, 7)}: ${result.step.state} (${result.step.reason})`;
  if (result.error) return `${head}\nMerge failed: ${result.error}`;
  return result.merged ? `${head}\nMerged as ${result.merged.slice(0, 7)}` : head;
}
