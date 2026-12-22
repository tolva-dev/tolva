import type { Module } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '@tolva/runtime/cli/command.ts';
import { nodeFileSystem } from '@tolva/runtime/git/filesystem.ts';
import { originForge } from '@tolva/runtime/forge/forge.ts';
import { baseCommit } from '@tolva/runtime/git/fetch.ts';
import { applyIssueSteps, type IssueResult } from '@tolva/runtime/issues/issues.ts';
import { writeAccess } from '@tolva/runtime/writer/access.ts';
import { resolveModules } from '@tolva/runtime/plugins.ts';
import { defaultPolicy } from '@tolva/runtime/config/policy.ts';
import { withWorktree } from '@tolva/runtime/git/worktree.ts';
import { measure } from '@tolva/ci/commands/quality/check/measure.ts';
import { toolSource } from '@tolva/runtime/tools/local.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { ledgerLabel } from './body.ts';
import { planLedger, plannedWork } from './plan.ts';
import { builtinModules } from '@tolva/runtime/builtins/index.ts';
import { commandSpecs } from '../../../command-specs.ts';

export interface LedgerView {
  base: string;
  issues: IssueResult[];
}

export function ledgerCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
) {
  const command: Command<LedgerView> = {
    ...commandSpecs['repo:ledger'],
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
  const head = await baseCommit(ctx.cwd, base, ctx.env);
  const tools = toolSource(ctx, ctx.cwd, head);
  const options = { modules, context: ctx, history: new Map(), weights: {}, tools };
  const report = await withWorktree(ctx.cwd, head, (path) =>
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
