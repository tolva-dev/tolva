import { detectFacts, runCheck, type Effect, type Module } from '@tolva/core';
import { slugOf, type Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { boundAgents, pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { initBody } from './body.ts';
import { initIdentity, originInstallUrl, type InstallUrlFor } from './identity.ts';
import { renderInit, type InitResult } from './render.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { suggestRuntime, withInvestigation } from './runtime-hints.ts';
import { knowledgeFacts } from './knowledge-facts.ts';
import { knowledgeFile } from './knowledge.ts';
import { planned, proposedFiles } from './proposed-files.ts';
import { investigateWith, investigationOf } from './investigate-step.ts';
import { draftSummary, draftWith, withDraft } from './draft-step.ts';
import { appSecrets, artifactSetupOf, workflowFile, workflowSetupOf } from './workflow.ts';
import { proposeInit } from './propose.ts';
import { refreshable, stampGenerated, wholeFile } from './generated.ts';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { updateBranch, updateSetup } from './update-step.ts';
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
    options: {
      draft: { type: 'boolean' },
      investigate: { type: 'boolean' },
      update: { type: 'boolean' },
    },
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
  const target = context.values.update ? updateBranch : branch;
  const open = await forge.findOpenPullRequest(target);
  if (open)
    return done({ branch: target, base: '', files: [], pullRequest: open, alreadyOpen: true }, []);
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
  const investigation = investigated && investigationOf(investigated, runtime);
  const known = await knowledgeFacts(fs, facts, runtime);
  const drafted = context.values.draft ? await draftWith(context, pick, where) : undefined;
  const draft = drafted && draftSummary(drafted);
  const drafts = drafted?.draft.knowledge;
  const templates = await proposedFiles(fs, modules, { facts, ecosystems, runtime }, workflow);
  const written = drafted ? withDraft(templates, drafted.draft) : templates;
  const whole = (file: FileChange) => wholeFile(file.path, workflow);
  if (context.values.update) {
    const generated = refreshable(written, workflow, Boolean(drafted?.draft.purpose));
    const updating = { repo: where.repo, fs, base, defaultBranch, runtime, knowledge: known };
    const updated = await updateSetup(context, access, {
      ...updating,
      generated,
      ...(drafts && { draft: drafts }),
      ...(investigation && { investigation }),
    });
    return done({ ...updated.result, ...(draft && { draft }) }, updated.effects);
  }
  const candidates = [
    ...written.map((file) => (whole(file) ? stampGenerated(file) : file)),
    knowledgeFile(known, drafts),
  ];
  const files = await Promise.all(candidates.map(async (file) => planned(fs, file)));
  const changes = candidates.filter((_, index) => files[index]?.action === 'create');
  const tools = toolSource(context, root, base);
  const report = await runCheck({ modules, fs, facts, ecosystems, bots, tools });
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
  const needs = { artifacts: artifactSetupOf(facts, ci), setup: workflowSetupOf(facts, ci) };
  const body = initBody(files, report, identity, needs, investigation);
  const proposal = { base, defaultBranch, branch, title, body, changes };
  const { pullRequest, effects } = await proposeInit(context, access, proposal);
  return done({ ...result, ...(pullRequest && { pullRequest }) }, effects);
}

function done(result: InitResult, effects: Effect[]) {
  return { result, effects, exitCode: exitCodes.ok };
}
