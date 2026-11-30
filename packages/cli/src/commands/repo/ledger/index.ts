import type { Module } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { git } from '../../../runtime/git/git.ts';
import { applyIssueSteps, type IssueResult } from '../../../runtime/issues/issues.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { resolveModules } from '../../../runtime/plugins.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { measure } from '../../quality/check/measure.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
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
    run: async (context) => {
      const tolva = await forgeFor(context.cwd, context.env);
      const ctx = await defaultPolicy(context, tolva);
      return ledger(ctx, await resolveModules(ctx, modules), tolva);
    },
    render: (view) =>
      view.issues.length === 0
        ? `no report-only signals on ${view.base}`
        : view.issues.map(describe).join('\n'),
  };
  return command;
}

async function ledger(ctx: CommandContext, modules: Module[], tolva: Forge) {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const base = await forge.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const tools = toolSource(ctx, ctx.cwd, `origin/${base}`);
  const options = { modules, context: ctx, history: new Map(), weights: {}, tools };
  const report = await withWorktree(ctx.cwd, `origin/${base}`, (path) =>
    measure(nodeFileSystem(path), options),
  );
  const open = await forge.openIssues(ledgerLabel);
  const steps = planLedger({ open, report, modules, planned: await plannedWork(forge) });
  const { issues, effects } = await applyIssueSteps(writer, steps);
  return { result: { base, issues }, effects, exitCode: exitCodes.ok };
}

function describe(issue: IssueResult): string {
  const number = issue.number === undefined ? '' : ` #${issue.number}`;
  return `${issue.outcome}${number}: ${issue.fingerprint}`;
}
