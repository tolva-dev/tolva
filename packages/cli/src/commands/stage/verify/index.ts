import {
  acceptedDifferences,
  decideVerify,
  findingAnnotations,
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
import { pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { pullFromEvent, writeSummary } from './ci.ts';
import { gatherChange, statusContext, type Change } from './gather.ts';
import { withIntent, type IntentSources } from './intent/judge.ts';
import { recipeEvidenceAt } from './recipe-evidence.ts';
import { recordJudgment } from './record.ts';
import { verifyReport, type ReportInput } from './report/index.ts';
import { fileDifferences } from './runtime/difference-ideas.ts';
import { loadRegistry, ownerRegistry, resolveModules } from '../../../runtime/plugins.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { writeAccess, type WriteAccess } from '../../../runtime/writer/access.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { throwFailure, type Writer, type Written } from '../../../runtime/writer/writer.ts';
import { pullSubject, withSubjectLock } from '../../../runtime/locks/subject.ts';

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
  agentsFor: AgentPicker = pickAgents,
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
    run: (ctx) =>
      withSubjectLock(ctx.env, pullSubject(ctx.positionals[0]), forgeFor, (locked) =>
        verify(ctx, modules, locked, agentsFor),
      ),
    render: (result) => verifyReport(result),
  };
  return command;
}

/** With `--ci`, the pull request of the run, from the CI providers of the owner's registry. */
async function ciPull(ctx: CommandContext): Promise<number | undefined> {
  if (!ctx.values.ci) return undefined;
  return pullFromEvent(ctx.env, (await ownerRegistry(ctx)).ci);
}

async function verify(
  ctx: CommandContext,
  modules: Module[],
  forgeFor: ForgeFactory,
  agentsFor: AgentPicker,
) {
  const number = pullNumber(ctx.positionals[0] ?? (await ciPull(ctx)));
  const tolva = await forgeFor(ctx.cwd, ctx.env);
  const judged = await basePolicy(ctx, (await tolva.pullRequest(number)).baseRef);
  const access = writeAccess(judged, { tolva });
  const { view: forge, writer } = access;
  const resolved = await resolveModules(judged, modules);
  const change = await gatherChange(judged, forge, number, resolved, agentsFor);
  const outcome = await withIntent(
    judged,
    decideVerify(change.inputs),
    intentSources(change, forge),
  );
  recordJudgment(ctx, forge, change, outcome);
  const pull = { repo: slugOf(forge.repo), number, origin: change.origin };
  const recipe = await recipeEvidenceAt(judged, pull, change);
  const result = { ...resultOf(number, forge, change, outcome), ...(recipe && { recipe }) };
  if (ctx.values.ci)
    await writeSummary(ctx.env, verifyReport(result), (await loadRegistry(judged)).ci);
  // In CI a decision is not a failed job: the pending status carries it to the owner and to Land.
  const exitCode =
    ctx.values.ci && outcome.verdict === 'needs-decision' ? exitCodes.ok : exits[outcome.verdict];
  const published = await publishIn(ctx, writer, result);
  const filed = await accepted(judged, access, result);
  return { result, effects: [...published, ...settled(ctx, filed)], exitCode };
}

/** Files the differences a person accepted on this head as Build ideas, when the owner asks. */
function accepted(ctx: CommandContext, access: WriteAccess, result: VerifyResult) {
  const { differential, findings } = result.outcome;
  const changes = acceptedDifferences(differential?.results ?? [], findings);
  const from = { source: { kind: 'accepted', pull: result.number } as const, write: source };
  return fileDifferences(ctx, access, changes, from);
}

function intentSources(change: Change, forge: ForgeView): IntentSources {
  const { pull, head, agents, typed } = change;
  return {
    where: { repo: slugOf(forge.repo), pull: pull.number, head },
    pull: { number: pull.number, title: pull.title, body: pull.body },
    agentsFor: agents,
    settings: typed?.settings,
  };
}

function resultOf(number: number, forge: ForgeView, change: Change, outcome: VerifyOutcome) {
  const { head, base, origin, summary, policy, ignoredAnswers, typed } = change;
  const { quality, checks, verdicts } = change.inputs;
  return {
    ...{ number, repo: forge.repo, forge: siteOf(forge), head, base, origin, outcome, quality },
    ...{ checks, policy },
    ...{ change: summary, overrides: verdicts.overrides },
    ...(ignoredAnswers.length > 0 && { ignoredAnswers }),
    ...(typed && { typed: { classification: typed.classification, recipe: typed.recipe } }),
  };
}

async function publishIn(ctx: CommandContext, writer: Writer, result: VerifyResult) {
  return settled(ctx, await writer.write(publishWrites(result)));
}

function settled(ctx: CommandContext, records: readonly Written[]): Effect[] {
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
