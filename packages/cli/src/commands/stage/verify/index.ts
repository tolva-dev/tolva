import {
  decideVerify,
  findingAnnotations,
  judgmentEvents,
  writeEffect,
  type Effect,
  type Module,
  type Override,
  type VerifyOutcome,
  type Write,
} from '@tolva/core';
import { siteOf, slugOf, type Forge, type ForgeView, type RepoRef } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { pullFromEvent, writeSummary } from './ci.ts';
import { gatherChange, statusContext, type Change } from './gather.ts';
import { verifyReport, type ReportInput } from './report/index.ts';
import { resolveModules } from '../../../runtime/plugins.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { throwFailure, type Writer, type Written } from '../../../runtime/writer/writer.ts';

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

const source = { command: 'stage:verify' };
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
  const { view: forge, writer } = writeAccess(ctx, { tolva: await forgeFor(ctx.cwd, ctx.env) });
  const judged = await basePolicy(ctx, (await forge.pullRequest(number)).baseRef);
  const change = await gatherChange(judged, forge, number, await resolveModules(judged, modules));
  const outcome = decideVerify(change.inputs);
  recordJudgment(ctx, forge, change, outcome);
  const result = resultOf(number, forge, change, outcome);
  if (ctx.values.ci) await writeSummary(ctx.env, verifyReport(result));
  // In CI a decision is not a failed job: the pending status carries it to the owner and to Land.
  const exitCode =
    ctx.values.ci && outcome.verdict === 'needs-decision' ? exitCodes.ok : exits[outcome.verdict];
  return { result, effects: await publishIn(ctx, writer, result), exitCode };
}

function recordJudgment(
  ctx: CommandContext,
  forge: ForgeView,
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

function resultOf(number: number, forge: ForgeView, change: Change, outcome: VerifyOutcome) {
  const { head, base, origin, summary, policy, ignoredAnswers } = change;
  const { quality, checks, verdicts } = change.inputs;
  return {
    ...{ number, repo: forge.repo, forge: siteOf(forge), head, base, origin, outcome, quality },
    ...{ checks, policy },
    ...{ change: summary, overrides: verdicts.overrides },
    ...(ignoredAnswers.length > 0 && { ignoredAnswers }),
  };
}

async function publishIn(ctx: CommandContext, writer: Writer, result: VerifyResult) {
  const records = await writer.write(publishWrites(result));
  if (!ctx.values.ci) throwFailure(records);
  return records.map(ciEffect);
}

/** In CI a write that failed is reported, not raised, so the job still shows the verdict. */
function ciEffect(record: Written): Effect {
  if (record.outcome !== 'failed') return writeEffect(record);
  const ref = `not posted: ${record.reason ?? ''}`.slice(0, 200);
  return { ...writeEffect(record), ref };
}

function pullNumber(value: string | number | undefined): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new CliError('usage: tolva stage:verify <pull request number>');
  }
  return number;
}

function publishWrites(result: VerifyResult): Write[] {
  const verdict = result.outcome.verdict;
  const pull = { number: result.number, head: result.head };
  const report = verifyReport(result);
  const run = {
    ...{ sha: result.head, name: statusContext, conclusion: states[verdict] },
    ...{ title: descriptions[verdict], summary: report },
    annotations: findingAnnotations(result.outcome.findings),
  };
  return [
    pullWrite('check-run', pull, run, source),
    pullWrite('summary-comment', pull, { marker: 'verify', body: report }, source),
  ];
}
