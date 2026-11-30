import type { Agent } from '@tolva/agents';
import type { IsTestFile, Module } from '@tolva/core';
import { commitAuthor, slugOf, type Forge, type GitAuthor } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { botIdentity, git } from '../../../runtime/git/git.ts';
import { fixIn } from '../../quality/fix/index.ts';
import { fixByAgent, type FixOutcome } from './agent-fix.ts';
import { improveBody, improveTitle } from './body.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { agentNotes, postCommentIntents } from './intents.ts';
import { branchFor, type Candidate } from './select.ts';

const testFile = /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|_(test|spec)\.\w+$/;

export interface Applied {
  outcome: 'opened' | Exclude<FixOutcome, { ok: true }>['outcome'];
  detail: string;
  url?: string;
  files?: string[];
}

export interface ApplyContext {
  ctx: CommandContext;
  modules: Module[];
  forge: Forge;
  base: string;
  agent: Agent | undefined;
  isTest: IsTestFile;
}

export async function applyCandidate(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
): Promise<Applied> {
  const fixed = await fixCandidate(path, candidate, context);
  if (!fixed.ok) return { outcome: fixed.outcome, detail: fixed.detail };
  const branch = branchFor(candidate.rule);
  const rules = intentRules(context.ctx.config);
  const notes = fixed.edit ? await agentNotes(path, fixed.edit, rules) : '';
  await commitAndPush(path, branch, improveTitle(candidate), commitAuthor(context.forge.identity));
  const signals = candidate.signals.filter((signal) => fixed.resolved.includes(signal.fingerprint));
  const pull = await context.forge.createPullRequest({
    head: branch,
    base: context.base,
    title: improveTitle(candidate),
    body: improveBody({ ...candidate, signals }, candidate.value - fixed.resolved.length, notes),
  });
  if (fixed.edit) await postCommentIntents(context, pull.number, fixed.edit);
  return { outcome: 'opened', detail: `opened #${pull.number}`, url: pull.url, files: fixed.files };
}

async function fixCandidate(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
): Promise<FixOutcome> {
  const { ctx, modules, forge, agent, isTest } = context;
  if (candidate.fixer === 'agent') {
    if (!agent) return { ok: false, outcome: 'unfixed', detail: 'no agent is available' };
    return fixByAgent(path, candidate, {
      ctx,
      modules,
      agent,
      repository: slugOf(forge.repo),
      test: ctx.config.repo?.revise?.test,
      isTest,
    });
  }
  const only = candidate.signals.map((signal) => signal.fingerprint);
  const fixed = await fixIn(path, { ...ctx, dryRun: false }, modules, { forge, only });
  const resolved = fixed.results
    .filter((result) => result.resolved)
    .map((result) => result.fingerprint);
  if (resolved.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'no signal was resolved by its fix' };
  const touched = fixed.files.filter((file) => testFile.test(file));
  if (touched.length > 0)
    return {
      ok: false,
      outcome: 'refused',
      detail: `the fixes touch tests (${touched.join(', ')})`,
    };
  return { ok: true, resolved, files: fixed.files };
}

async function commitAndPush(path: string, branch: string, message: string, author?: GitAuthor) {
  await git(path, ['checkout', '--quiet', '-B', branch]);
  await git(path, ['add', '-A']);
  await git(path, ['-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', message], {
    env: botIdentity(author),
  });
  await git(path, ['push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`]);
}
