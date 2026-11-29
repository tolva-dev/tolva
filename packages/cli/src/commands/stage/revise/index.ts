import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import type { Action } from '@tolva/core';
import { reconcileOnce } from '../../../runtime/stage/reconcile.ts';
import { needsHumanLabel } from '../land/index.ts';
import { decideRevise } from './decide.ts';
import {
  applyPush,
  defaultRepairAgent,
  escalate,
  type RepairAgent,
  type Repaired,
} from './pushed.ts';
import type { Repair } from './repairs.ts';
import { readRevise, reviseMarker, type ReviseSnapshot } from './snapshot.ts';

export interface ReviseResult {
  number: number;
  head: string;
  repair: string;
  reason: string;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

const marker = reviseMarker;

export function reviseCommand(
  forgeFor: ForgeFactory = originForge,
  repairAgent: RepairAgent = defaultRepairAgent,
) {
  const command: Command<ReviseResult> = {
    name: 'stage:revise',
    aliases: [],
    scope: 'forge',
    summary: 'Repair a pull request: ask bots to rebase, or push fixes where allowed',
    options: {},
    run: (ctx) => revise(ctx, forgeFor, repairAgent),
    render: (r) => `#${r.number} @ ${r.head.slice(0, 7)}: ${r.repair} (${r.reason})`,
  };
  return command;
}

async function revise(context: CommandContext, forgeFor: ForgeFactory, repairAgent: RepairAgent) {
  const number = Number(context.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:revise <pull request number>');
  const forge = await forgeFor(context.cwd, context.env);
  const ctx = await basePolicy(context, (await forge.pullRequest(number)).baseRef);
  let seen: ReviseSnapshot | undefined;
  const pass = await reconcileOnce<ReviseSnapshot, Repaired>({
    read: async () => (seen = await readRevise(ctx, forge, number)),
    decide: decideRevise,
    apply: (action, current) => applyRevise(ctx, forge, current, action, repairAgent),
    dryRun: ctx.dryRun,
  });
  const head = seen?.head ?? '';
  const target = `#${number}`;
  if (seen?.held)
    return {
      result: { number, head, repair: 'none', reason: seen.held },
      effects: [],
      exitCode: exitCodes.waiting,
    };
  if (!pass.action || pass.outcome === 'stale')
    return {
      result: { number, head, repair: 'none', reason: pass.reason },
      effects: [],
      exitCode: pass.outcome === 'stale' ? exitCodes.waiting : exitCodes.ok,
    };
  const planned = plannedRepair(pass.action);
  if (pass.outcome === 'planned')
    return {
      result: { number, head, ...planned },
      effects: [
        {
          kind: planned.kind,
          target: planned.kind === 'push' ? (seen?.pull.headRef ?? target) : target,
          applied: false,
        },
      ],
      exitCode: exitCodes.waiting,
    };
  const repaired = pass.result ?? { repair: planned.repair, reason: pass.reason, effects: [] };
  return {
    result: { number, head, repair: repaired.repair, reason: repaired.reason },
    effects: repaired.effects,
    exitCode: exitCodes.waiting,
  };
}

function plannedRepair(action: Action) {
  if (action.kind === 'escalate')
    return { repair: 'escalate', reason: action.reason, kind: 'escalate' };
  if (action.payload?.push) return { repair: 'push', reason: action.reason, kind: 'push' };
  const kind = action.payload?.repair ?? 'comment';
  return { repair: kind, reason: action.reason, kind };
}

async function applyRevise(
  ctx: CommandContext,
  forge: Forge,
  snapshot: ReviseSnapshot,
  action: Action,
  repairAgent: RepairAgent,
): Promise<Repaired> {
  const { pull } = snapshot;
  const target = `#${pull.number}`;
  if (action.kind === 'escalate') {
    await escalate(
      forge,
      pull.number,
      'tolva gave up revising this pull request after repeated attempts.',
    );
    return {
      repair: 'escalate',
      reason: action.reason,
      effects: [{ kind: 'label', target, applied: true, ref: needsHumanLabel }],
    };
  }
  const mode = action.payload?.push;
  if (mode === 'fix' || mode === 'merge') return applyPush(ctx, forge, pull, mode, repairAgent);
  const repair = {
    kind: action.payload?.repair,
    body: action.payload?.body ?? '',
    reason: action.reason,
  } as Repair;
  const ref = await apply(forge, pull.number, pull.headSha, repair);
  return {
    repair: repair.kind,
    reason: action.reason,
    effects: [{ kind: repair.kind, target, applied: true, ref }],
  };
}

async function apply(forge: Forge, number: number, head: string, repair: Repair): Promise<string> {
  if (repair.kind === 'comment') return forge.comment(number, `${repair.body}\n\n${marker(head)}`);
  if (repair.kind === 'body') {
    await forge.updateBody(number, `${repair.body}\n${marker(head)}`);
    return 'body';
  }
  return '';
}
