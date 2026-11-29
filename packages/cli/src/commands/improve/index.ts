import type { Module } from '@tolva/core';
import { builtinModules } from '@tolva/modules';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { nodeFileSystem } from '../../filesystem.ts';
import { originForge } from '../../forge.ts';
import { git } from '../../git.ts';
import { readHistory } from '../../history-store.ts';
import { loadPurpose } from '../../purpose.ts';
import { withWorktree } from '../../worktree.ts';
import { measure } from '../check/measure.ts';
import { seriesOf } from '@tolva/core';
import type { ForgeFactory } from '../fix/index.ts';
import { applyCandidate, type Applied } from './apply.ts';
import { branchFor, candidatesOf, choose, type Candidate } from './select.ts';

export interface ImproveView {
  rule?: string;
  branch?: string;
  signals?: string[];
  outcome: Applied['outcome'] | 'planned' | 'idle';
  detail: string;
  url?: string;
}

export function improveCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
) {
  const command: Command<ImproveView> = {
    name: 'stage:improve',
    aliases: ['improve'],
    scope: 'github',
    summary: 'Open one pull request that fixes the most pressing deterministic signals',
    options: {},
    run: (ctx) => improve(ctx, modules, forgeFor),
    render: (view) =>
      [view.rule && `${view.rule} → ${view.branch}`, `${view.outcome}: ${view.detail}`, view.url]
        .filter(Boolean)
        .join('\n'),
  };
  return command;
}

async function improve(ctx: CommandContext, modules: Module[], forgeFor: ForgeFactory) {
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const base = await forge.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const [open, closed, history] = await Promise.all([
    forge.openPullRequests(),
    forge.closedPullRequests(),
    readHistory(ctx.cwd).catch(() => []),
  ]);
  const settings = {
    wip: ctx.config.repo?.improve?.wip ?? 2,
    cooldownDays: ctx.config.repo?.improve?.cooldownDays ?? 30,
  };
  const view = await withWorktree(ctx.cwd, `origin/${base}`, async (path) => {
    const fs = nodeFileSystem(path);
    const weights = (await loadPurpose(fs))?.weights ?? {};
    const report = await measure(fs, {
      modules,
      context: ctx,
      history: seriesOf(history),
      weights,
    });
    const pulls = { open: open.map((pull) => pull.headRef), closed };
    const chosen = choose(candidatesOf(report), pulls, settings, new Date());
    if (!chosen.candidate) return { outcome: 'idle', detail: chosen.reason } satisfies ImproveView;
    if (ctx.dryRun)
      return {
        ...describe(chosen.candidate),
        outcome: 'planned',
        detail: 'would apply the fixes and open a pull request',
      } satisfies ImproveView;
    return {
      ...describe(chosen.candidate),
      ...(await applyCandidate(path, chosen.candidate, { ctx, modules, forge, base })),
    } satisfies ImproveView;
  });
  const effects =
    view.outcome === 'opened' || view.outcome === 'planned'
      ? [{ kind: 'pull-request', target: view.branch ?? '', applied: view.outcome === 'opened' }]
      : [];
  return {
    result: view,
    effects,
    exitCode:
      view.outcome === 'opened' || view.outcome === 'planned' || view.outcome === 'idle'
        ? exitCodes.ok
        : exitCodes.negative,
  };
}

function describe(candidate: Candidate) {
  return {
    rule: candidate.rule,
    branch: branchFor(candidate.rule),
    signals: candidate.signals.map((s) => s.fingerprint),
  };
}
