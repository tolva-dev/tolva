import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { commitFiles } from '../../../runtime/git/git-commit.ts';
import { git, gitOrUndefined } from '../../../runtime/git/git.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { learnBranch, lessonsFrom, type IgnoreEntry } from './compile.ts';
import { configPath, withIgnores } from './config-edit.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';

export interface LearnView {
  outcome: 'opened' | 'planned' | 'idle' | 'held';
  detail: string;
  entries: IgnoreEntry[];
  url?: string;
}

export function learnCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<LearnView> = {
    name: 'stage:learn',
    aliases: [],
    scope: 'forge',
    summary: 'Propose ignore entries in .tolva/config.yml for improvements closed unmerged',
    options: {},
    run: (ctx) => learn(ctx, forgeFor),
    render: (view) =>
      [`${view.outcome}: ${view.detail}`, ...view.entries.map(describeEntry), view.url]
        .filter(Boolean)
        .join('\n'),
  };
  return command;
}

async function learn(ctx: CommandContext, forgeFor: ForgeFactory) {
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const held = await heldBy(forge);
  if (held)
    return {
      result: { outcome: 'held', detail: held, entries: [] } satisfies LearnView,
      effects: [],
      exitCode: exitCodes.waiting,
    };
  const [open, closed] = await Promise.all([forge.openPullRequests(), forge.closedPullRequests()]);
  if (open.some((pull) => pull.headRef === learnBranch))
    return done({ outcome: 'idle', detail: 'a learn pull request is already open', entries: [] });
  const entries = lessonsFrom(closed, ctx.config.repo?.improve?.ignore ?? []);
  if (entries.length === 0)
    return done({
      outcome: 'idle',
      detail: 'no improvement was closed unmerged since the last lesson',
      entries,
    });
  if (ctx.dryRun) return done({ outcome: 'planned', detail: 'would open a pull request', entries });
  const base = await forge.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const existing = await gitOrUndefined(ctx.cwd, ['show', `origin/${base}:${configPath}`]);
  const title = 'chore(tolva): ignore improvements closed unmerged';
  const commit = await commitFiles(
    ctx.cwd,
    `origin/${base}`,
    [{ path: configPath, content: withIgnores(existing, entries) }],
    title,
  );
  await git(ctx.cwd, ['push', '--quiet', 'origin', `${commit}:refs/heads/${learnBranch}`]);
  const pull = await forge.createPullRequest({
    head: learnBranch,
    base,
    title,
    body: learnBody(entries),
  });
  return done({ outcome: 'opened', detail: `opened #${pull.number}`, entries, url: pull.url });
}

function done(view: LearnView) {
  const effects =
    view.outcome === 'idle'
      ? []
      : [{ kind: 'pull-request', target: learnBranch, applied: view.outcome === 'opened' }];
  return { result: view, effects, exitCode: exitCodes.ok };
}

function learnBody(entries: IgnoreEntry[]): string {
  return [
    'These improvements were closed without merging. Merging this pull request stops `tolva improve`',
    'from proposing them again; closing it keeps them eligible after the cool-down.',
    '',
    ...entries.map((entry) => `- ${describeEntry(entry)}`),
  ].join('\n');
}

function describeEntry(entry: IgnoreEntry): string {
  return `${entry.fingerprint ? `\`${entry.fingerprint}\` of ` : 'all of '}\`${entry.rule}\` (${entry.reason})`;
}
