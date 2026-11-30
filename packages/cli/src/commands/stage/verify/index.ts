import {
  decideVerify,
  judgmentEvents,
  type Module,
  type Override,
  type VerifyOutcome,
} from '@tolva/core';
import { siteOf, slugOf, type Forge, type RepoRef } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { pullFromEvent, writeSummary } from './ci.ts';
import { gatherChange, statusContext, type Change } from './gather.ts';
import { verifyReport, type ReportInput } from './report/index.ts';
import { resolveModules } from '../../../runtime/plugins.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

export interface VerifyResult extends ReportInput {
  repo: RepoRef;
  number: number;
  /** `/tolva accept` and `/tolva reject` comments that applied to this head. */
  overrides: Override[];
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

const marker = '<!-- tolva:verify -->';
const states = {
  pass: 'success',
  fail: 'failure',
  pending: 'pending',
  'needs-decision': 'pending',
} as const;
const exits = {
  pass: exitCodes.ok,
  fail: exitCodes.negative,
  pending: exitCodes.waiting,
  'needs-decision': exitCodes.waiting,
} as const;
const descriptions = {
  pass: 'tolva: pass',
  fail: 'tolva: fail',
  pending: 'tolva: pending',
  'needs-decision': 'tolva: needs a decision',
} as const;

export function verifyCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
) {
  const command: Command<VerifyResult> = {
    name: 'stage:verify',
    aliases: ['verify'],
    scope: 'forge',
    summary: 'Judge a pull request head and post the verdict and report',
    options: {
      ci: { type: 'boolean' },
      artifacts: { type: 'string' },
      wait: { type: 'string' },
    },
    run: (ctx) => verify(ctx, modules, forgeFor),
    render: (result) => verifyReport(result),
  };
  return command;
}

async function verify(ctx: CommandContext, modules: Module[], forgeFor: ForgeFactory) {
  const number = pullNumber(
    ctx.positionals[0] ?? (ctx.values.ci ? await pullFromEvent(ctx.env) : undefined),
  );
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const judged = await basePolicy(ctx, (await forge.pullRequest(number)).baseRef);
  const change = await gatherChange(judged, forge, number, await resolveModules(judged, modules));
  const outcome = decideVerify(change.inputs);
  recordJudgment(ctx, forge, change, outcome);
  const result = resultOf(number, forge, change, outcome);
  if (ctx.values.ci) await writeSummary(ctx.env, verifyReport(result));
  // In CI a decision is not a failed job: the pending status carries it to the owner and to Land.
  const exitCode =
    ctx.values.ci && outcome.verdict === 'needs-decision' ? exitCodes.ok : exits[outcome.verdict];
  return { result, effects: await publishIn(ctx, forge, result), exitCode };
}

function recordJudgment(
  ctx: CommandContext,
  forge: Forge,
  change: Change,
  { verdict, findings }: VerifyOutcome,
) {
  const scope = {
    repo: slugOf(forge.repo),
    pull: change.pull.number,
    head: change.head,
    status: statusContext,
  };
  [...change.decisionEvents, ...judgmentEvents(scope, verdict, findings)].forEach(
    ctx.events.record,
  );
}

function resultOf(number: number, forge: Forge, change: Change, outcome: VerifyOutcome) {
  const { head, base, origin, summary, policy, ignoredAnswers } = change;
  const { quality, checks, verdicts } = change.inputs;
  return {
    ...{ number, repo: forge.repo, forge: siteOf(forge), head, base, origin, outcome, quality },
    ...{ checks, policy },
    ...{ change: summary, overrides: verdicts.overrides },
    ...(ignoredAnswers.length > 0 && { ignoredAnswers }),
  };
}

async function publishIn(ctx: CommandContext, forge: Forge, result: VerifyResult) {
  try {
    return await publish(forge, result, ctx.dryRun);
  } catch (error) {
    if (!ctx.values.ci) throw error;
    const reason = `not posted: ${error instanceof Error ? error.message : String(error)}`.slice(
      0,
      200,
    );
    return [{ kind: 'status', target: `#${result.number}`, applied: false, ref: reason }];
  }
}

function pullNumber(value: string | number | undefined): number {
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
  await forge.setStatus(result.head, statusContext, states[verdict], descriptions[verdict]);
  const url = await forge.upsertComment(result.number, marker, verifyReport(result));
  return [
    { kind: 'status', target, applied: true, ref: states[verdict] },
    { kind: 'comment', target: `#${result.number}`, applied: true, ref: url },
  ];
}
