import { writeEffect, type Effect } from '@tolva/core';
import { commitAuthor, repositoryPulls, slugOf, type ForgeView } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { commitFiles } from '../../../runtime/git/git-commit.ts';
import { gitOrUndefined } from '../../../runtime/git/git.ts';
import { baseCommit } from '../../../runtime/git/fetch.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import {
  plannedProposal,
  proposalWrites,
  proposedBy,
  type Proposal,
} from '../../../runtime/writer/proposal.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { declinedSince } from '../improve/declined.ts';
import {
  lastLesson,
  learnBranch,
  lessonsFrom,
  type ClosedPull,
  type IgnoreEntry,
} from './compile.ts';
import { lessonsFromDeclines } from './declined.ts';
import { configPath, withIgnores } from './config-edit.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { repositoryWork, withSubjectLock } from '../../../runtime/locks/subject.ts';
import { commandSpecs } from '../../../command-specs.ts';

export interface LearnView {
  outcome: 'opened' | 'planned' | 'idle' | 'held' | 'stale' | 'refused';
  detail: string;
  entries: IgnoreEntry[];
  url?: string;
}

export function learnCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<LearnView> = {
    ...commandSpecs['stage:learn'],
    run: (ctx) =>
      withSubjectLock(ctx.env, repositoryWork, forgeFor, (locked) => learn(ctx, locked)),
    render: (view) =>
      [`${view.outcome}: ${view.detail}`, ...view.entries.map(describeEntry), view.url]
        .filter(Boolean)
        .join('\n'),
  };
  return command;
}

async function learn(context: CommandContext, forgeFor: ForgeFactory) {
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await defaultPolicy(context, tolva);
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const held = await heldBy(forge);
  if (held) return waiting({ outcome: 'held', detail: held, entries: [] });
  const { open, closed } = await repositoryPulls(forge);
  if (open.some((pull) => pull.headRef === learnBranch))
    return done({ outcome: 'idle', detail: 'a learn pull request is already open', entries: [] });
  const entries = lessonsOf(ctx, forge, closed);
  if (entries.length === 0)
    return done({
      outcome: 'idle',
      detail: 'no improvement was closed unmerged or declined since the last lesson',
      entries,
    });
  if (ctx.dryRun)
    return done(
      { outcome: 'planned', detail: 'would open a pull request', entries },
      plannedProposal(learnBranch),
    );
  const records = await writer.write(
    proposalWrites(await proposalOf(ctx, forge, entries), { command: 'stage:learn' }),
  );
  const proposed = proposedBy(records);
  const effects = records.map(writeEffect);
  if (proposed.outcome !== 'opened')
    return waiting({ outcome: proposed.outcome, detail: proposed.reason, entries }, effects);
  const detail = `opened #${proposed.number}`;
  return done({ outcome: 'opened', detail, entries, url: proposed.url }, effects);
}

/** The lessons of improvements closed unmerged, then of those the fix agent declined. */
function lessonsOf(ctx: CommandContext, forge: ForgeView, closed: ClosedPull[]): IgnoreEntry[] {
  const ignore = ctx.config.repo?.improve?.ignore ?? [];
  const pulled = lessonsFrom(closed, ignore);
  const since = new Date(lastLesson(closed)).toISOString();
  const declined = declinedSince(ctx.events.query, slugOf(forge.repo), since);
  return [...pulled, ...lessonsFromDeclines(declined, [...ignore, ...pulled])];
}

/** The commit adding the entries to the config on the default branch, as the forge's identity. */
async function proposalOf(
  ctx: CommandContext,
  forge: ForgeView,
  entries: IgnoreEntry[],
): Promise<Proposal> {
  const base = await forge.defaultBranch();
  const head = await baseCommit(ctx.cwd, base, ctx.env);
  const existing = await gitOrUndefined(ctx.cwd, ['show', `${head}:${configPath}`]);
  const title = 'chore(tolva): ignore improvements closed unmerged or declined';
  const change = { path: configPath, content: withIgnores(existing, entries) };
  const author = commitAuthor(forge.identity);
  const commit = await commitFiles(ctx.cwd, head, [change], title, author);
  const remote = await remoteBranch(ctx.cwd, learnBranch);
  return { branch: learnBranch, commit, remote, base, title, body: learnBody(entries) };
}

function done(view: LearnView, effects: Effect[] = []) {
  return { result: view, effects, exitCode: exitCodes.ok };
}

function waiting(view: LearnView, effects: Effect[] = []) {
  return { result: view, effects, exitCode: exitCodes.waiting };
}

function learnBody(entries: IgnoreEntry[]): string {
  return [
    'These improvements were closed without merging, or their fix agent declined them as wrong',
    'findings. Merging this pull request stops `tolva improve` from proposing them again; closing it',
    'keeps them eligible after the cool-down. When a module setting is what makes the findings wrong,',
    'fixing that setting instead stops the signals at the source.',
    '',
    ...entries.map((entry) => `- ${describeEntry(entry)}`),
  ].join('\n');
}

function describeEntry(entry: IgnoreEntry): string {
  return `${entry.fingerprint ? `\`${entry.fingerprint}\` of ` : 'all of '}\`${entry.rule}\` (${entry.reason})`;
}
