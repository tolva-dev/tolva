import {
  detectFacts,
  runCheck,
  type Ecosystem,
  type FileSystem,
  type Module,
  type RepoFacts,
} from '@tolva/core';
import type { Forge, PullRequest } from '@tolva/forge';
import { builtinModules } from '@tolva/modules';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { git } from '../../git.ts';
import { commitFiles, type FileChange } from '../../git-commit.ts';
import { gitFileSystem } from '../../git-filesystem.ts';
import { pickAgents, type AgentPicker } from '../../agents.ts';
import { withWorktree } from '../../worktree.ts';
import { initBody, type PlannedFile } from './body.ts';
import { draftModel, type Draft } from './draft.ts';
import { originForge } from '../../forge.ts';
import { configTemplate, purposeTemplate } from './templates.ts';
import { pinActions } from './pins.ts';
import { recipeFor, workflowTemplate } from './workflow.ts';
import { resolveEcosystems, resolveModules } from '../../plugins.ts';

export interface InitResult {
  branch: string;
  base: string;
  files: PlannedFile[];
  pullRequest?: PullRequest;
  alreadyOpen: boolean;
  draft?: { agent: string; features: number; error?: string };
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
    scope: 'github',
    summary: 'Propose tolva configuration, a purpose draft, and a workflow as a pull request',
    options: { draft: { type: 'boolean' } },
    run: async (context) =>
      init(context, await resolveModules(context, modules), forgeFor, agentsFor),
    render: renderInit,
  };
  return command;
}

async function init(
  context: CommandContext,
  modules: Module[],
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
  const ecosystems = await resolveEcosystems(context);
  const facts = await detectFacts(fs, ecosystems);
  const recipe = await recipeFor(fs, facts, ecosystems);
  const pins = await pinActions(forge, [
    'tolva-dev/tolva',
    'actions/checkout',
    'anchore/sbom-action',
    ...(recipe?.actions ?? []),
  ]);
  const workflow = await workflowTemplate({ defaultBranch, fs, facts, ecosystems, pins });
  const templates = await proposedFiles(fs, modules, { facts, ecosystems }, workflow);
  const drafted = context.values.draft
    ? await draftWith(context, agentsFor, root, base)
    : undefined;
  const candidates = drafted ? withDraft(templates, drafted.draft) : templates;
  const files = await Promise.all(candidates.map(async (file) => planned(fs, file)));
  const changes = candidates.filter((_, index) => files[index]?.action === 'create');
  const report = await runCheck({ modules, fs, facts, ecosystems });
  const draft = drafted && {
    agent: drafted.agent,
    features: drafted.draft.features.length,
    ...(drafted.draft.error && { error: drafted.draft.error }),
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
  root: string,
  base: string,
) {
  const { reviewer } = agentsFor(context);
  const draft = await withWorktree(root, base, (cwd) => draftModel(reviewer, cwd));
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
  workflow: string,
) {
  const [readmePath] = await fs.glob('README*');
  const readme = readmePath ? await fs.read(readmePath) : undefined;
  const files: FileChange[] = [
    { path: '.tolva/config.yml', content: configTemplate(modules, facts, ecosystems) },
    { path: '.tolva/purpose.md', content: purposeTemplate(readme) },
  ];
  if (!facts.ci.includes('github-actions')) return files;
  return [...files, { path: '.github/workflows/tolva.yml', content: workflow }];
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
  const drafted = result.draft
    ? result.draft.error
      ? `Draft by ${result.draft.agent} failed (${result.draft.error}); templates used instead.`
      : `Drafted by ${result.draft.agent}: purpose and ${result.draft.features} feature(s), all proposed.`
    : '';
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
