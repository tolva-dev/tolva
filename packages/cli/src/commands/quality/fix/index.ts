import {
  detectFacts,
  planFixes,
  type ArtifactSource,
  type CheckReport,
  type FixResult,
  type Module,
  type Signal,
} from '@tolva/core';
import type { Forge, ForgeView } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { measure } from '../check/measure.ts';
import { loadRegistry, resolveModules } from '../../../runtime/plugins.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { commandRunner, type CommandRunner } from '../../../runtime/tools/commands.ts';
import { applyPlan } from './apply-plan.ts';
import { toolSource } from '../../../runtime/tools/local.ts';

export interface FixView {
  results: (FixResult & { resolved: boolean })[];
  files: string[];
  /** The ecosystem commands the fixes ran, or would run on --dry-run. */
  commands: string[];
}

export interface FixOptions {
  forge?: ForgeView;
  only?: string[];
  runner?: CommandRunner;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export function fixCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  runner?: CommandRunner,
) {
  const command: Command<FixView> = {
    name: 'quality:fix',
    aliases: ['fix'],
    scope: 'worktree',
    summary: 'Apply deterministic fixes to signals in the working tree and check they are gone',
    options: {},
    run: async (ctx) => fix(ctx, await resolveModules(ctx, modules), forgeFor, runner),
    render: renderFix,
  };
  return command;
}

export async function fixIn(
  root: string,
  ctx: CommandContext,
  modules: Module[],
  options: FixOptions,
): Promise<FixView> {
  const signals = (await signalsIn(root, ctx, modules)).filter(
    (signal) =>
      signal.fixable === 'deterministic' &&
      (!options.only?.length || options.only.includes(signal.fingerprint)),
  );
  const resolveActionRef =
    options.forge &&
    ((action: string, ref: string) =>
      options.forge?.resolveRef(action, ref) ?? Promise.resolve(undefined));
  const fs = nodeFileSystem(root);
  const { ecosystems, bots, ci } = await loadRegistry(ctx);
  const plan = await planFixes(modules, signals, {
    fs,
    facts: await detectFacts(fs, { ecosystems, ci }),
    bots,
    ecosystems,
    ...(resolveActionRef && { resolveActionRef }),
  });
  const runner = options.runner ?? defaultRunner(ctx);
  const applied = await applyPlan(root, plan, { dryRun: ctx.dryRun, runner });
  const remaining = ctx.dryRun
    ? new Set<string>()
    : new Set((await signalsIn(root, ctx, modules)).map((s) => s.fingerprint));
  const results = applied.results.map((result) => ({
    ...result,
    resolved: result.status === 'fixed' && !remaining.has(result.fingerprint),
  }));
  return { results, files: plan.edits.map((edit) => edit.path), commands: applied.commands };
}

function defaultRunner({ env, system }: CommandContext): CommandRunner {
  return commandRunner({ env, commandExists: (name) => system.commandExists(name) });
}

async function fix(
  ctx: CommandContext,
  modules: Module[],
  forgeFor: ForgeFactory,
  runner: CommandRunner | undefined,
) {
  const forge = await forgeFor(ctx.cwd, ctx.env).catch(() => undefined);
  const view = await fixIn(ctx.cwd, ctx, modules, {
    ...(forge && { forge }),
    only: ctx.positionals,
    ...(runner && { runner }),
  });
  const applied = !ctx.dryRun;
  const effects = [
    ...view.files.map((target) => ({ kind: 'write', target, applied })),
    ...view.commands.map((target) => ({ kind: 'run', target, applied })),
  ];
  return { result: view, effects, exitCode: exitCodes.ok };
}

export async function signalsIn(
  root: string,
  ctx: CommandContext,
  modules: Module[],
  artifacts?: ArtifactSource,
): Promise<Signal[]> {
  const report = await reportIn(root, ctx, modules, artifacts);
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  );
}

/** Measures the working tree at `root` with its local tools, without history, and with CI artifacts if given. */
export async function reportIn(
  root: string,
  ctx: CommandContext,
  modules: Module[],
  artifacts?: ArtifactSource,
): Promise<CheckReport> {
  const fs = nodeFileSystem(root);
  const weights = (await loadPurpose(fs))?.weights ?? {};
  const tools = toolSource(ctx, root);
  const options = { modules, context: ctx, history: new Map(), weights, tools };
  return measure(fs, { ...options, ...(artifacts && { artifacts }) });
}

function renderFix({ results }: FixView): string {
  if (results.length === 0) return 'No deterministic fixes apply.';
  return results
    .map(
      (r) =>
        `${(r.resolved ? 'fixed' : r.status === 'fixed' ? 'not resolved' : r.status).padEnd(14)}${r.rule}  ${r.fingerprint}${r.detail ? `  ${r.detail}` : ''}`,
    )
    .join('\n');
}
