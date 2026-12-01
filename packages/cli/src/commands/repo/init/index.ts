import {
  detectFacts,
  runCheck,
  type Effect,
  type Ecosystem,
  type FileSystem,
  type Module,
  type RepoFacts,
  writeEffect,
} from '@tolva/core';
import { commitAuthor, slugOf, type Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { git } from '../../../runtime/git/git.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { plannedProposal, proposalWrites, proposedBy } from '../../../runtime/writer/proposal.ts';
import { commitFiles, type FileChange } from '../../../runtime/git/git-commit.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { boundAgents, pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { initBody, type PlannedFile } from './body.ts';
import { initIdentity, originInstallUrl, type InstallUrlFor } from './identity.ts';
import { renderInit, type InitResult } from './render.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { configTemplate, purposeTemplate } from './templates.ts';
import {
  runtimeLines,
  suggestRuntime,
  withInvestigation,
  type RuntimeSuggestion,
} from './runtime-hints.ts';
import { investigateWith, investigationOf } from './investigate-step.ts';
import { draftWith, withDraft } from './draft-step.ts';
import { appSecrets, artifactSetupOf, workflowFile } from './workflow.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { builtinModules, builtinPlugins } from '../../../runtime/builtins/index.ts';
import type { Registry } from '../../../runtime/registry.ts';

export type { InitResult } from './render.ts';

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

interface InitDeps {
  forgeFor: ForgeFactory;
  agentsFor: AgentPicker;
  installUrlFor: InstallUrlFor;
}

const branch = 'tolva/init';
const title = 'chore: set up tolva';

export function initCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
  installUrlFor: InstallUrlFor = originInstallUrl,
) {
  const command: Command<InitResult> = {
    name: 'repo:init',
    aliases: ['init'],
    scope: 'forge',
    summary: 'Propose tolva configuration, a purpose draft, and a workflow as a pull request',
    options: { draft: { type: 'boolean' }, investigate: { type: 'boolean' } },
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      const ctx = await defaultPolicy(context, tolva);
      return init(ctx, await loadRegistry(ctx, builtinPlugins(modules)), {
        forgeFor: async () => tolva,
        agentsFor,
        installUrlFor,
      });
    },
    render: renderInit,
  };
  return command;
}

async function init(
  context: CommandContext,
  { modules, agents, ci, ecosystems, bots, forges }: Registry,
  { forgeFor, agentsFor, installUrlFor }: InitDeps,
) {
  const root = context.cwd;
  const access = writeAccess(context, { tolva: await forgeFor(root, context.env) });
  const forge = access.view;
  const open = await forge.findOpenPullRequest(branch);
  if (open) return done({ branch, base: '', files: [], pullRequest: open, alreadyOpen: true }, []);
  const defaultBranch = await forge.defaultBranch();
  await git(root, ['fetch', '--quiet', 'origin', defaultBranch]);
  const base = (await git(root, ['rev-parse', `origin/${defaultBranch}`])).trim();
  const fs = await gitFileSystem(root, base);
  const facts = await detectFacts(fs, { ecosystems, ci });
  const identity = initIdentity(
    forge.identity,
    await installUrlFor(root, forges),
    appSecrets(facts, ci),
  );
  const app = identity.kind === 'app';
  const workflow = await workflowFile(forge, { defaultBranch, fs, facts, ecosystems, app }, ci);
  const pick = boundAgents(agentsFor, agents, forges);
  const where = { root, base, repo: slugOf(forge.repo) };
  const declared = await suggestRuntime(fs, facts, ecosystems);
  const investigated = context.values.investigate
    ? await investigateWith(context, pick, declared, where)
    : undefined;
  const runtime = investigated ? withInvestigation(declared, investigated.found) : declared;
  const templates = await proposedFiles(fs, modules, { facts, ecosystems, runtime }, workflow);
  const drafted = context.values.draft ? await draftWith(context, pick, where) : undefined;
  const candidates = drafted ? withDraft(templates, drafted.draft) : templates;
  const files = await Promise.all(candidates.map(async (file) => planned(fs, file)));
  const changes = candidates.filter((_, index) => files[index]?.action === 'create');
  const tools = toolSource(context, root, base);
  const report = await runCheck({ modules, fs, facts, ecosystems, bots, tools });
  const draft = drafted && {
    agent: drafted.agent,
    features: drafted.draft.features.length,
    ...(drafted.draft.error && { error: drafted.draft.error }),
    ...(drafted.draft.stopped && { stopped: drafted.draft.stopped }),
  };
  const investigation = investigated && investigationOf(investigated, runtime);
  const result = {
    branch,
    base: defaultBranch,
    files,
    alreadyOpen: false,
    identity,
    repo: slugOf(forge.repo),
    ...(draft && { draft }),
    ...(investigation && { investigation }),
  };
  if (changes.length === 0) return done(result, []);
  if (context.dryRun) return done(result, [commitEffect(false), ...plannedProposal(branch)]);
  const commit = await commitFiles(root, base, changes, title, commitAuthor(forge.identity));
  const body = initBody(files, report, identity, artifactSetupOf(facts, ci), investigation);
  const remote = await remoteBranch(root, branch);
  const proposal = { branch, commit, remote, base: defaultBranch, title, body };
  const records = await access.writer.write(proposalWrites(proposal, { command: 'repo:init' }));
  const proposed = proposedBy(records);
  const effects = [commitEffect(true, commit), ...records.map(writeEffect)];
  if (proposed.outcome !== 'opened') throw new CliError(`${branch}: ${proposed.reason}`);
  return done({ ...result, pullRequest: { number: proposed.number, url: proposed.url } }, effects);
}

interface ProposedFrom {
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
  runtime: RuntimeSuggestion;
}

async function proposedFiles(
  fs: FileSystem,
  modules: Module[],
  { facts, ecosystems, runtime }: ProposedFrom,
  workflow: FileChange | undefined,
) {
  const [readmePath] = await fs.glob('README*');
  const readme = readmePath ? await fs.read(readmePath) : undefined;
  const lines = runtimeLines(runtime);
  const files: FileChange[] = [
    { path: '.tolva/config.yml', content: configTemplate(modules, facts, ecosystems, lines) },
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

function commitEffect(applied: boolean, commit?: string): Effect {
  return { kind: 'commit', target: branch, applied, ...(commit && { ref: commit }) };
}

function done(result: InitResult, effects: Effect[]) {
  return { result, effects, exitCode: exitCodes.ok };
}
