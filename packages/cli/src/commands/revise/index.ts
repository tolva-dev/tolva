import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { basePolicy } from '../../policy.ts';
import { originForge } from '../../forge.ts';
import { defaultRepairAgent, pushedRevise, reviseMarker, type RepairAgent } from './pushed.ts';
import { repairFor, type Repair } from './repairs.ts';
import { heldBy } from '../../hold.ts';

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
    scope: 'github',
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
  const pull = await forge.pullRequest(number);
  const held = await heldBy(forge);
  if (held)
    return {
      result: { number, head: pull.headSha, repair: 'none', reason: held },
      effects: [],
      exitCode: exitCodes.waiting,
    };
  const ctx = await basePolicy(context, pull.baseRef);
  const pushed = await pushedRevise(ctx, forge, pull, repairAgent);
  if (pushed) return pushed;
  const requested = await alreadyRequested(forge, number, pull.body, pull.headSha);
  const repair = repairFor(pull, requested ? pull.headSha : undefined);
  const result = { number, head: pull.headSha, repair: repair.kind, reason: repair.reason };
  if (repair.kind === 'none') return { result, effects: [], exitCode: exitCodes.ok };
  const target = `#${number}`;
  if (ctx.dryRun)
    return {
      result,
      effects: [{ kind: repair.kind, target, applied: false }],
      exitCode: exitCodes.waiting,
    };
  const ref = await apply(forge, number, pull.headSha, repair);
  return {
    result,
    effects: [{ kind: repair.kind, target, applied: true, ref }],
    exitCode: exitCodes.waiting,
  };
}

async function alreadyRequested(forge: Forge, number: number, body: string, head: string) {
  if (body.includes(marker(head))) return true;
  return (await forge.comments(number)).some((comment) => comment.includes(marker(head)));
}

async function apply(forge: Forge, number: number, head: string, repair: Repair): Promise<string> {
  if (repair.kind === 'comment') return forge.comment(number, `${repair.body}\n\n${marker(head)}`);
  if (repair.kind === 'body') {
    await forge.updateBody(number, `${repair.body}\n${marker(head)}`);
    return 'body';
  }
  return '';
}
