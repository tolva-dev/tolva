import { decideVerify, type DiffReport, type Module, type VerifyOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { builtinModules } from '@tolva/modules';
import { pickAgents, type AgentPicker } from '../../agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { originForge } from '../../forge.ts';
import { gatherChange, statusContext } from './gather.ts';
import { verifyReport } from './report.ts';
import { maybeReview } from './review/select.ts';

export interface VerifyResult {
  number: number;
  head: string;
  base: string;
  origin: string;
  outcome: VerifyOutcome;
  quality: DiffReport;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

const marker = '<!-- tolva:verify -->';
const states = { pass: 'success', fail: 'failure', pending: 'pending' } as const;
const exits = { pass: exitCodes.ok, fail: exitCodes.negative, pending: exitCodes.waiting } as const;

export function verifyCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<VerifyResult> = {
    name: 'stage:verify',
    aliases: ['verify'],
    scope: 'github',
    summary: 'Judge a pull request head and post the verdict and report',
    options: { review: { type: 'boolean' }, wait: { type: 'string' } },
    run: (ctx) => verify(ctx, modules, forgeFor, agentsFor),
    render: (result) => verifyReport(result),
  };
  return command;
}

async function verify(
  ctx: CommandContext,
  modules: Module[],
  forgeFor: ForgeFactory,
  agentsFor: AgentPicker,
) {
  const number = pullNumber(ctx.positionals[0]);
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const change = await gatherChange(ctx, forge, number, modules);
  const review = await maybeReview(ctx, change, agentsFor);
  const outcome = decideVerify({ ...change.inputs, ...(review && { review }) });
  const { head, base, origin } = change;
  const result = { number, head, base, origin, outcome, quality: change.inputs.quality };
  return {
    result,
    effects: await publish(forge, result, ctx.dryRun),
    exitCode: exits[outcome.verdict],
  };
}

function pullNumber(value: string | undefined): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new CliError('usage: tolva stage:verify <pull request number>');
  }
  return number;
}

async function publish(forge: Forge, result: VerifyResult, dryRun: boolean) {
  const target = `#${result.number}@${result.head.slice(0, 7)}`;
  if (dryRun) {
    return [
      { kind: 'status', target, applied: false },
      { kind: 'comment', target: `#${result.number}`, applied: false },
    ];
  }
  const verdict = result.outcome.verdict;
  await forge.setStatus(result.head, statusContext, states[verdict], `tolva: ${verdict}`);
  const url = await forge.upsertComment(result.number, marker, verifyReport(result));
  return [
    { kind: 'status', target, applied: true, ref: states[verdict] },
    { kind: 'comment', target: `#${result.number}`, applied: true, ref: url },
  ];
}
