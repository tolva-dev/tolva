import {
  areasOf,
  findingAnnotations,
  judge,
  judgmentEvents,
  parseUnifiedDiff,
  readReviewMarker,
  reviewOutcomeFindings,
  selectReview,
  type DiffFile,
  type Effect,
  type EffectRule,
  type Judged,
  type Origin,
  type Override,
  type ReviewOutcome,
  type Verdict,
  type Write,
  writeEffect,
} from '@tolva/core';
import { slugOf, type Forge, type ForgeView, type PullRequestDetails } from '@tolva/forge';
import { boundAgents, pickAgents, type AgentPicker } from '@tolva/runtime/agents.ts';
import type { Command, CommandContext, ExitCode } from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { intentRules } from '@tolva/runtime/config/intents.ts';
import { basePolicy } from '@tolva/runtime/config/policy.ts';
import { dailyBudgetLimit } from '@tolva/runtime/limits/budget.ts';
import { originForge } from '@tolva/runtime/forge/forge.ts';
import { git } from '@tolva/runtime/git/git.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import {
  noUpdateDetail,
  noUpdateReason,
  updateReaders,
} from '@tolva/runtime/dependencies/readers.ts';
import { fetchRevisions } from '@tolva/ci/commands/stage/verify/gather.ts';
import { originOf } from '@tolva/ci/commands/stage/verify/origin.ts';
import { defaultRunner, type Runner } from './dependency/facts.ts';
import { defaultFetcher, type Fetcher } from './dependency/fetch.ts';
import { dependencyReview } from './kinds.ts';
import { readVerdictAnswers } from '@tolva/runtime/stage/overrides.ts';
import { reviewEvents } from './panel-events.ts';
import { reconcileOnce } from '@tolva/runtime/stage/reconcile.ts';
import { alreadyReviewed, decideReview, readReview, type ReviewSnapshot } from './decide.ts';
import { reviewReport, type ReviewVerdict } from './report/index.ts';
import { codeReviews, type CodeReviews } from './reviewers.ts';
import { panelOf, typeReview, typedAgents } from './typed.ts';
import type { TypedPull } from '@tolva/runtime/report/work-type.ts';
import { writeAccess, type WriteAccess } from '@tolva/runtime/writer/access.ts';
import { pullWrite } from '@tolva/runtime/writer/build.ts';
import { throwFailure } from '@tolva/runtime/writer/writer.ts';
import { pullSubject, withSubjectLock } from '@tolva/runtime/locks/subject.ts';
import { commandSpecs } from '../../../command-specs.ts';

export type { ReviewVerdict };

export interface ReviewResult {
  number: number;
  head: string;
  verdict: ReviewVerdict;
  reason?: string;
  /** More on the reason, for the check run's summary: what tolva reads when it skipped. */
  detail?: string;
  outcome?: ReviewOutcome;
  external?: ReviewOutcome[];
  url?: string;
  patchId?: string;
  /** `/tolva accept` and `/tolva reject` comments that applied to this head. */
  overrides?: Override[];
  /** The work type the pull request was classified as, whose settings the review ran with. */
  typed?: TypedPull;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export const reviewContext = 'tolva/review';
const source = { command: 'stage:review' };
const exits: Record<ReviewVerdict, ExitCode> = {
  pass: 0,
  fail: 1,
  skipped: 0,
  waiting: 3,
  'needs-decision': 3,
};
const states = {
  pass: 'success',
  fail: 'failure',
  skipped: 'success',
  'needs-decision': 'pending',
} as const;

export function reviewCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
  runner: Runner = defaultRunner,
  fetcher: Fetcher = defaultFetcher,
) {
  const command: Command<ReviewResult> = {
    ...commandSpecs['stage:review'],
    run: (ctx) =>
      withSubjectLock(ctx.env, pullSubject(ctx.positionals[0]), forgeFor, (locked) =>
        review(ctx, locked, agentsFor, { runner, fetcher }),
      ),
    render: (r) =>
      `#${r.number} @ ${r.head.slice(0, 7)}: ${r.verdict}${r.reason ? ` (${r.reason})` : ''}${r.url ? `\n${r.url}` : ''}`,
  };
  return command;
}

async function review(
  context: CommandContext,
  forgeFor: ForgeFactory,
  agentsFor: AgentPicker,
  upstream: Upstream,
) {
  const number = Number(context.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:review <pull request number>');
  const tolva = await forgeFor(context.cwd, context.env);
  const pull = await tolva.pullRequest(number);
  const ctx = await basePolicy(context, pull.baseRef);
  const access = writeAccess(ctx, { tolva });
  const forge = access.view;
  const pass = await reconcileOnce<ReviewSnapshot, Reviewed>({
    read: () => readReview(forge, number),
    decide: (snapshot) => decideReview(snapshot, ctx.values.force === true),
    apply: (_action, current) => reviewHead(ctx, access, current.pull, { agentsFor, ...upstream }),
  });
  if (pass.outcome === 'applied' && pass.result) return pass.result;
  const verdict = pass.reason === alreadyReviewed ? 'skipped' : 'waiting';
  return done({ number, head: pull.headSha, verdict, reason: pass.reason }, []);
}

type Reviewed = ReturnType<typeof done>;

/** How readers look upstream: commands and https GETs. */
interface Upstream {
  runner: Runner;
  fetcher: Fetcher;
}

async function reviewHead(
  ctx: CommandContext,
  access: WriteAccess,
  pull: PullRequestDetails,
  { agentsFor, runner, fetcher }: Upstream & { agentsFor: AgentPicker },
): Promise<Reviewed> {
  const { number } = pull;
  const forge = access.view;
  const { head, base } = await fetchRevisions(ctx.cwd, number, pull, ctx.env);
  const diff = await git(ctx.cwd, ['diff', '--no-color', base, head]);
  const files = parseUnifiedDiff(diff);
  const patchId = await patchIdOf(ctx.cwd, diff);
  const skip = (reason: string, detail?: string) =>
    finish(
      ctx,
      access,
      { number, head, verdict: 'skipped', reason, ...(detail && { detail }) },
      files,
    );
  const earlier = ctx.values.force ? undefined : await earlierVerdict(forge, number, patchId);
  if (earlier) {
    const reused = {
      number,
      head,
      verdict: earlier,
      reason: 'same change as an earlier reviewed head',
    };
    return finish(ctx, access, reused, files);
  }
  const registry = await loadRegistry(ctx);
  const origin = originOf(pull, registry.bots, forge.repo);
  const decision = selectReview({ files });
  if (!decision.run) return skip(decision.reason ?? '');
  const bound = boundAgents(agentsFor, registry.agents, registry.forges);
  const revisions = { base, head };
  const typing = { ctx, forge, registry, pull, origin, revisions, files, agentsFor: bound };
  const typed = await typeReview(typing);
  const kind = origin === 'dependency' ? 'dependency-review' : 'review';
  const request = {
    ctx,
    agentsFor: typedAgents(bound, typed?.settings, kind),
    panel: panelOf(typed?.settings),
    settings: typed?.settings,
    forge,
    runner,
    fetcher,
    head,
    base,
    pull: { title: pull.title, body: pull.body, diff, repository: slugOf(forge.repo), head },
    readers: updateReaders(registry),
    files,
  };
  const spent = dailyBudgetLimit(ctx, { repo: slugOf(forge.repo), work: 'review' });
  if (spent) return skip(spent);
  const reviews = await reviewsFor(origin === 'dependency', request, number, registry);
  if (reviews === 'waiting')
    return done({ number, head, verdict: 'waiting', reason: 'waiting for external reviewers' }, []);
  if (!reviews) return skip(noUpdateReason, noUpdateDetail(request.readers));
  return judgedReview(ctx, access, reviews, { pull, files, origin, head, patchId, typed });
}

/** The verdict over every reviewer's outcome, with the overrides answered on this head. */
async function judgedReview(
  ctx: CommandContext,
  access: WriteAccess,
  reviews: CodeReviews,
  {
    pull,
    files,
    origin,
    head,
    patchId,
    typed,
  }: {
    pull: PullRequestDetails;
    files: DiffFile[];
    origin: Origin;
    head: string;
    patchId: string;
    typed: Awaited<ReturnType<typeof typeReview>>;
  },
): Promise<Reviewed> {
  const { number } = pull;
  const forge = access.view;
  const all = [...(reviews.own ? [reviews.own] : []), ...reviews.external];
  const error = all.find((outcome) => outcome.error)?.error;
  const { overrides, events } = await readVerdictAnswers(forge, number, head);
  const scope = { repo: slugOf(forge.repo), pull: number, head };
  const rules = intentRules(ctx.config);
  [...events, ...reviewEvents(scope, reviews, rules)].forEach(ctx.events.record);
  const judged = judgmentOf(all, ctx, { pull, files, overrides, origin });
  const result = {
    number,
    head,
    verdict: reviewVerdict(judged.verdict),
    patchId,
    ...(overrides.length > 0 && { overrides }),
    ...(typed && { typed: { classification: typed.classification, recipe: typed.recipe } }),
    ...(reviews.own && { outcome: reviews.own }),
    ...(reviews.external.length > 0 && { external: reviews.external }),
    ...(error && { reason: error }),
  };
  return finish(ctx, access, result, files, judged.findings);
}

/** Only Verify closes a change: a reject among review findings fails the review. */
function reviewVerdict(verdict: Verdict) {
  if (verdict === 'pending') return 'waiting' as const;
  return verdict === 'reject' ? ('fail' as const) : verdict;
}

async function reviewsFor(
  dependency: boolean,
  request: Parameters<typeof dependencyReview>[0],
  number: number,
  registry: Registry,
): Promise<CodeReviews | 'waiting' | undefined> {
  if (dependency) {
    const own = await dependencyReview(request);
    return own && { own, external: [] };
  }
  const reviewers = request.ctx.config.repo?.review?.code ?? ['tolva'];
  return codeReviews(request, number, reviewers, registry.reviewers);
}

async function patchIdOf(root: string, diff: string): Promise<string> {
  if (!diff.trim()) return '';
  return (await git(root, ['patch-id', '--stable'], { input: diff })).split(' ')[0] ?? '';
}

async function earlierVerdict(forge: ForgeView, number: number, patchId: string) {
  if (!patchId) return undefined;
  const matching = (await forge.reviews(number))
    .map(readReviewMarker)
    .filter((marker) => marker?.patch === patchId);
  return matching.at(-1)?.verdict;
}

/** The marker that lets a later head with the same patch reuse a plain pass or fail. */
function reuseMarker(result: ReviewResult) {
  const { patchId: patch, verdict, overrides } = result;
  const reusable = !overrides && (verdict === 'pass' || verdict === 'fail');
  return patch && reusable ? { marker: { patch, verdict } } : {};
}

/** The shared judgment over every reviewer's findings, with the base branch's rules. */
function judgmentOf(
  outcomes: ReviewOutcome[],
  ctx: CommandContext,
  {
    pull,
    files,
    overrides,
    origin,
  }: { pull: PullRequestDetails; files: DiffFile[]; overrides: Override[]; origin: Origin },
) {
  const configured = ctx.config.repo?.areas;
  const areas = configured
    ? areasOf(
        files.map((file) => file.path),
        configured,
      )
    : [];
  const rules = (ctx.config.repo?.verdicts ?? []) as EffectRule[];
  return judge(outcomes.flatMap(reviewOutcomeFindings), {
    rules,
    context: { origin, areas },
    head: pull.headSha,
    overrides,
  });
}

async function finish(
  ctx: CommandContext,
  { view, writer }: WriteAccess,
  result: ReviewResult,
  files: DiffFile[],
  judged: Judged[] = [],
) {
  const scope = {
    repo: slugOf(view.repo),
    pull: result.number,
    head: result.head,
    status: reviewContext,
  };
  judgmentEvents(scope, result.verdict, judged).forEach(ctx.events.record);
  const records = await writer.write(reviewWrites(view, result, { files, judged }));
  throwFailure(records);
  const url = records.find((record) => record.write.kind === 'review')?.ref;
  return done({ ...result, ...(url && { url }) }, records.map(writeEffect));
}

/** The check run for the verdict, then the review itself when the own reviewer ran. */
function reviewWrites(
  forge: ForgeView,
  result: ReviewResult,
  rest: { files: DiffFile[]; judged: Judged[] },
): Write[] {
  const state = states[result.verdict as keyof typeof states];
  if (!state) return [];
  const pull = { number: result.number, head: result.head };
  const post = result.outcome?.status === 'ran' && reportOf(forge, result, result.outcome, rest);
  const title = reviewTitle(result);
  const run = {
    ...{ sha: result.head, name: reviewContext, conclusion: state, title },
    ...{
      summary: post ? post.body : summaryOf(title, result),
      annotations: findingAnnotations(rest.judged),
    },
  };
  const runWrite = pullWrite('check-run', pull, run, source);
  if (!post) return [runWrite];
  const review = { commit: result.head, ...post, ...reuseMarker(result) };
  return [runWrite, pullWrite('review', pull, review, source)];
}

function summaryOf(title: string, { detail }: ReviewResult): string {
  return detail ? `${title}\n\n${detail}` : title;
}

function reviewTitle({ verdict, reason }: ReviewResult): string {
  const shown = verdict === 'needs-decision' ? 'needs a decision' : verdict;
  return `tolva review: ${shown}${reason ? ` (${reason})` : ''}`;
}

function reportOf(
  forge: ForgeView,
  result: ReviewResult,
  outcome: ReviewOutcome,
  rest: { files: DiffFile[]; judged: Judged[] },
) {
  const { number, head, verdict, external = [], overrides, typed } = result;
  const base = { forge, head, number, verdict, outcome, external, typed };
  return reviewReport({ ...base, ...rest, ...(overrides && { overrides }) });
}

function done(result: ReviewResult, effects: Effect[]) {
  return { result, effects, exitCode: exits[result.verdict] };
}
