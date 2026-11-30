import {
  detectFacts,
  runCheck,
  type Ecosystem,
  type FileSystem,
  type Module,
  type RepoFacts,
} from '@tolva/core';
import { slugOf, type Forge, type PullRequest } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { commitFiles, type FileChange } from '../../../runtime/git/git-commit.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { initBody, type PlannedFile } from './body.ts';
import { draftModel, type Draft } from './draft.ts';
import { draftEvent } from './draft-event.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { configTemplate, purposeTemplate } from './templates.ts';
import { workflowFile } from './workflow.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { builtinModules, builtinPlugins } from '../../../runtime/builtins/index.ts';
import type { Registry } from '../../../runtime/registry.ts';

export interface InitResult {
  branch: string;
  base: string;
  files: PlannedFile[];
  pullRequest?: PullRequest;
  alreadyOpen: boolean;
  draft?: { agent: string; features: number; error?: string; stopped?: string };
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

const branch = 'tolva/init';
const title = 'chore: set up tolva';

export function initCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<InitResult> = {
    name: 'repo:init',
    aliases: ['init'],
    scope: 'forge',
    summary: 'Propose tolva configuration, a purpose draft, and a workflow as a pull request',
    options: { draft: { type: 'boolean' } },
    run: async (context) =>
      init(context, await loadRegistry(context, builtinPlugins(modules)), forgeFor, agentsFor),
    render: renderInit,
  };
  return command;
}

async function init(
  context: CommandContext,
  { modules, agents, ci, ecosystems, bots }: Registry,
  forgeFor: ForgeFactory,
  agentsFor: AgentPicker,
) {
  const root = context.cwd;
  const forge = await forgeFor(root, context.env);
  const open = await forge.findOpenPullRequest(branch);
  if (open) return done({ branch, base: '', files: [], pullRequest: open, alreadyOpen: true }, []);
  const defaultBranch = await forge.defaultBranch();
  await git(root, ['fetch', '--quiet', 'origin', defaultBranch]);
  const base = (await git(root, ['rev-parse', `origin/${defaultBranch}`])).trim();
  const fs = await gitFileSystem(root, base);
  const facts = await detectFacts(fs, { ecosystems, ci });
  const workflow = await workflowFile(forge, { defaultBranch, fs, facts, ecosystems }, ci);
  const templates = await proposedFiles(fs, modules, { facts, ecosystems }, workflow);
  const drafted = context.values.draft
    ? await draftWith(context, (ctx) => agentsFor(ctx, agents), {
        root,
        base,
        repo: slugOf(forge.repo),
      })
    : undefined;
  const candidates = drafted ? withDraft(templates, drafted.draft) : templates;
  const files = await Promise.all(candidates.map(async (file) => planned(fs, file)));
  const changes = candidates.filter((_, index) => files[index]?.action === 'create');
  const report = await runCheck({ modules, fs, facts, ecosystems, bots });
  const draft = drafted && {
    agent: drafted.agent,
    features: drafted.draft.features.length,
    ...(drafted.draft.error && { error: drafted.draft.error }),
    ...(drafted.draft.stopped && { stopped: drafted.draft.stopped }),
  };
  const result = {
    branch,
    base: defaultBranch,
    files,
    alreadyOpen: false,
    ...(draft && { draft }),
  };
  if (changes.length === 0) return done(result, []);
  if (context.dryRun) return done(result, plannedEffects(false));
  const commit = await commitFiles(root, base, changes, title);
  await git(root, ['push', '--quiet', 'origin', `${commit}:refs/heads/${branch}`]);
  const pullRequest = await forge.createPullRequest({
    head: branch,
    base: defaultBranch,
    title,
    body: initBody(files, report),
  });
  return done({ ...result, pullRequest }, plannedEffects(true, commit, pullRequest.url));
}

async function draftWith(
  context: CommandContext,
  agentsFor: AgentPicker,
  { root, base, repo }: { root: string; base: string; repo: string },
) {
  const { reviewer } = agentsFor(context);
  const subject = { repository: repo, head: base };
  const draft = await withWorktree(root, base, (cwd) => draftModel(reviewer, cwd, subject));
  context.events.record(draftEvent({ repo, base }, draft));
  return { agent: reviewer.name, draft };
}

function withDraft(templates: FileChange[], draft: Draft): FileChange[] {
  const files = templates.map((file) =>
    file.path === '.tolva/purpose.md' && draft.purpose ? { ...file, content: draft.purpose } : file,
  );
  return [...files, ...draft.features];
}

async function proposedFiles(
  fs: FileSystem,
  modules: Module[],
  { facts, ecosystems }: { facts: RepoFacts; ecosystems: readonly Ecosystem[] },
  workflow: FileChange | undefined,
) {
  const [readmePath] = await fs.glob('README*');
  const readme = readmePath ? await fs.read(readmePath) : undefined;
  const files: FileChange[] = [
    { path: '.tolva/config.yml', content: configTemplate(modules, facts, ecosystems) },
    { path: '.tolva/purpose.md', content: purposeTemplate(readme) },
  ];
  return workflow ? [...files, workflow] : files;
}

async function planned(fs: FileSystem, file: FileChange): Promise<PlannedFile> {
  return {
    path: file.path,
    action: (await fs.read(file.path)) === undefined ? 'create' : 'exists',
  };
}

function plannedEffects(applied: boolean, commit?: string, url?: string) {
  return [
    { kind: 'commit', target: branch, applied, ...(commit && { ref: commit }) },
    { kind: 'push', target: branch, applied, ...(commit && { ref: commit }) },
    { kind: 'open-pr', target: branch, applied, ...(url && { ref: url }) },
  ];
}

function done(result: InitResult, effects: ReturnType<typeof plannedEffects>) {
  return { result, effects, exitCode: exitCodes.ok };
}

function renderInit(result: InitResult): string {
  const drafted = result.draft ? draftLine(result.draft) : '';
  if (result.alreadyOpen) return `A setup pull request is already open: ${result.pullRequest?.url}`;
  const files = result.files.map(
    (file) => `  ${file.action === 'create' ? 'create' : 'keep  '}  ${file.path}`,
  );
  if (!result.files.some((file) => file.action === 'create'))
    return ['Already set up:', ...files].join('\n');
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : `Would open a pull request from ${result.branch}`;
  return [`Files against ${result.base}:`, ...files, '', ...(drafted ? [drafted] : []), next].join(
    '\n',
  );
}

function draftLine({ agent, features, error, stopped }: NonNullable<InitResult['draft']>): string {
  if (error) return `Draft by ${agent} failed (${error}); templates used instead.`;
  if (stopped) return `Draft by ${agent} ${stopped}; templates used instead.`;
  return `Drafted by ${agent}: purpose and ${features} feature(s), all proposed.`;
}
