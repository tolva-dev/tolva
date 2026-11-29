import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { detectFacts, planFixes, type FixResult, type Module, type Signal } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { measure } from '../check/measure.ts';
import { loadRegistry, resolveModules } from '../../../runtime/plugins.ts';
import { builtinModules, builtins } from '../../../runtime/builtins/index.ts';

export interface FixView {
  results: (FixResult & { resolved: boolean })[];
  files: string[];
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export function fixCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
) {
  const command: Command<FixView> = {
    name: 'quality:fix',
    aliases: ['fix'],
    scope: 'worktree',
    summary: 'Apply deterministic fixes to signals in the working tree and check they are gone',
    options: {},
    run: async (ctx) => fix(ctx, await resolveModules(ctx, modules), forgeFor),
    render: renderFix,
  };
  return command;
}

export async function fixIn(
  root: string,
  ctx: CommandContext,
  modules: Module[],
  options: { forge?: Forge; only?: string[] },
) {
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
  const { ecosystems, bots } = await loadRegistry(ctx);
  const plan = await planFixes(modules, signals, {
    fs,
    facts: await detectFacts(fs, { ecosystems, ci: builtins.ci }),
    bots,
    ...(resolveActionRef && { resolveActionRef }),
  });
  if (!ctx.dryRun)
    await Promise.all(plan.edits.map((edit) => write(join(root, edit.path), edit.content)));
  const remaining = ctx.dryRun
    ? new Set<string>()
    : new Set((await signalsIn(root, ctx, modules)).map((s) => s.fingerprint));
  const results = plan.results.map((result) => ({
    ...result,
    resolved: result.status === 'fixed' && !remaining.has(result.fingerprint),
  }));
  return { results, files: plan.edits.map((edit) => edit.path) };
}

async function fix(ctx: CommandContext, modules: Module[], forgeFor: ForgeFactory) {
  const forge = await forgeFor(ctx.cwd, ctx.env).catch(() => undefined);
  const view = await fixIn(ctx.cwd, ctx, modules, {
    ...(forge && { forge }),
    only: ctx.positionals,
  });
  const effects = view.files.map((path) => ({ kind: 'write', target: path, applied: !ctx.dryRun }));
  return { result: view, effects, exitCode: exitCodes.ok };
}

export async function signalsIn(
  root: string,
  ctx: CommandContext,
  modules: Module[],
): Promise<Signal[]> {
  const fs = nodeFileSystem(root);
  const weights = (await loadPurpose(fs))?.weights ?? {};
  const report = await measure(fs, { modules, context: ctx, history: new Map(), weights });
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  );
}

async function write(path: string, content: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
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
