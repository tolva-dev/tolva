import type { Module } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { CommandContext } from '../../command.ts';
import { botIdentity, git } from '../../git.ts';
import { fixIn } from '../fix/index.ts';
import { improveBody, improveTitle } from './body.ts';
import { branchFor, type Candidate } from './select.ts';

const testFile = /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|_(test|spec)\.\w+$/;

export interface Applied {
  outcome: 'opened' | 'unfixed' | 'refused';
  detail: string;
  url?: string;
  files?: string[];
}

export async function applyCandidate(
  path: string,
  candidate: Candidate,
  context: { ctx: CommandContext; modules: Module[]; forge: Forge; base: string },
): Promise<Applied> {
  const { ctx, modules, forge, base } = context;
  const only = candidate.signals.map((signal) => signal.fingerprint);
  const fixed = await fixIn(path, { ...ctx, dryRun: false }, modules, { forge, only });
  const resolved = fixed.results.filter((result) => result.resolved);
  if (resolved.length === 0)
    return { outcome: 'unfixed', detail: 'no signal was resolved by its fix' };
  const touched = fixed.files.filter((file) => testFile.test(file));
  if (touched.length > 0)
    return { outcome: 'refused', detail: `the fixes touch tests (${touched.join(', ')})` };
  const branch = branchFor(candidate.rule);
  await commitAndPush(path, branch, improveTitle(candidate));
  const resolvedSignals = candidate.signals.filter((signal) =>
    resolved.some((result) => result.fingerprint === signal.fingerprint),
  );
  const shown = { ...candidate, signals: resolvedSignals };
  const pull = await forge.createPullRequest({
    head: branch,
    base,
    title: improveTitle(candidate),
    body: improveBody(shown, candidate.value - resolved.length),
  });
  return { outcome: 'opened', detail: `opened #${pull.number}`, url: pull.url, files: fixed.files };
}

async function commitAndPush(path: string, branch: string, message: string) {
  await git(path, ['checkout', '--quiet', '-b', branch]);
  await git(path, ['add', '-A']);
  await git(path, ['-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', message], {
    env: botIdentity,
  });
  await git(path, ['push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`]);
}
