import type { Effect, Module } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { git } from '../../../runtime/git/git.ts';
import { applyIssueSteps, resultOf, type IssueResult } from '../../../runtime/issues/issues.ts';
import { resolveModules } from '../../../runtime/plugins.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { measure } from '../../quality/check/measure.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { ledgerLabel } from './body.ts';
import { planLedger, plannedWork } from './plan.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

export interface LedgerView {
  base: string;
  issues: IssueResult[];
}

export function ledgerCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
) {
  const command: Command<LedgerView> = {
    name: 'repo:ledger',
    aliases: [],
    scope: 'forge',
    summary: 'Keep tolva:report issues in step with report-only signals',
    options: {},
    run: async (ctx) => ledger(ctx, await resolveModules(ctx, modules), forgeFor),
    render: (view) =>
      view.issues.length === 0
        ? `no report-only signals on ${view.base}`
        : view.issues.map(describe).join('\n'),
  };
  return command;
}

async function ledger(ctx: CommandContext, modules: Module[], forgeFor: ForgeFactory) {
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const base = await forge.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const report = await withWorktree(ctx.cwd, `origin/${base}`, (path) =>
    measure(nodeFileSystem(path), { modules, context: ctx, history: new Map(), weights: {} }),
  );
  const open = await forge.openIssues(ledgerLabel);
  const steps = planLedger({ open, report, modules, planned: plannedWork() });
  const issues = ctx.dryRun ? steps.map(resultOf) : await applyIssueSteps(forge, steps);
  return {
    result: { base, issues },
    effects: effectsOf(issues, !ctx.dryRun),
    exitCode: exitCodes.ok,
  };
}

const effectKinds: Partial<Record<IssueResult['outcome'], string>> = {
  created: 'open-issue',
  updated: 'edit-issue',
  closed: 'close-issue',
};

function effectsOf(issues: IssueResult[], applied: boolean): Effect[] {
  return issues.flatMap((issue) => {
    const kind = effectKinds[issue.outcome];
    const target = issue.number === undefined ? issue.fingerprint : `#${issue.number}`;
    return kind ? [{ kind, target, applied, ref: issue.fingerprint }] : [];
  });
}

function describe(issue: IssueResult): string {
  const number = issue.number === undefined ? '' : ` #${issue.number}`;
  return `${issue.outcome}${number}: ${issue.fingerprint}`;
}
