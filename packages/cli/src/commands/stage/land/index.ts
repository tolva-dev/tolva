import type { Action } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { reconcileOnce, type PassRecord } from '../../../runtime/stage/reconcile.ts';
import { readLand, type LandSnapshot } from './snapshot.ts';
import { decideLandStep, stepOf, type LandStep } from './steps.ts';

export interface LandResult {
  number: number;
  head: string;
  step: LandStep;
  rule: number | null;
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
const marker = '<!-- tolva:land -->';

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
  const forge = await forgeFor(context.cwd, context.env);
  const ctx = await basePolicy(context, (await forge.pullRequest(number)).baseRef);
  let seen: LandSnapshot | undefined;
  const pass = await reconcileOnce<LandSnapshot, Applied>({
    read: async () => (seen = await readLand(ctx, forge, number)),
    decide: decideLandStep,
    apply: (action, current) => act(forge, current.pull, action),
    dryRun: ctx.dryRun,
  });
  return outcomeOf(number, seen, pass);
}

interface Applied {
  effects: { kind: string; target: string; applied: boolean; ref?: string }[];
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
    pass: { digest: pass.digest, outcome: pass.outcome, reason: pass.reason },
    ...(pass.result?.merged !== undefined && { merged: pass.result.merged }),
    ...(pass.result?.error !== undefined && { error: pass.result.error }),
  };
  const planned =
    pass.outcome === 'planned' && pass.action
      ? [{ kind: pass.action.kind, target: `#${number}`, applied: false }]
      : [];
  const exitCode = pass.result?.merged
    ? exitCodes.ok
    : pass.result?.error
      ? exitCodes.negative
      : exitCodes.waiting;
  return { result, effects: [...planned, ...(pass.result?.effects ?? [])], exitCode };
}

async function act(forge: Forge, pull: PullRequestDetails, action: Action): Promise<Applied> {
  const target = `#${pull.number}`;
  if (action.kind === 'update-base') {
    await forge.updateBranch(pull.number, pull.headSha);
    return { effects: [{ kind: 'update-branch', target, applied: true }] };
  }
  if (action.kind === 'escalate') {
    await forge.addLabels(pull.number, [needsHumanLabel]);
    const url = await forge.upsertComment(
      pull.number,
      marker,
      `tolva cannot land this pull request: ${action.reason}.`,
    );
    return {
      effects: [
        { kind: 'label', target, applied: true, ref: needsHumanLabel },
        { kind: 'comment', target, applied: true, ref: url },
      ],
    };
  }
  const merged = await forge.merge(
    pull.number,
    pull.headSha,
    `Merge pull request #${pull.number} from ${pull.headRef}`,
  );
  if (!merged.merged) return { effects: [], error: merged.message };
  return {
    effects: [{ kind: 'merge', target, applied: true, ref: merged.sha ?? '' }],
    merged: merged.sha ?? '',
  };
}

function renderLand(result: LandResult): string {
  const head = `#${result.number} @ ${result.head.slice(0, 7)}: ${result.step.state} (${result.step.reason})`;
  if (result.error) return `${head}\nMerge failed: ${result.error}`;
  return result.merged ? `${head}\nMerged as ${result.merged.slice(0, 7)}` : head;
}
