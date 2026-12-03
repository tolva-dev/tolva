import {
  detectFacts,
  toolLabel,
  type Module,
  type ToolRequirement,
  type ToolSource,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { EmbeddedChecksums } from '../../../runtime/tools/checksums.ts';
import { embeddedChecksums } from '../../../runtime/tools/embedded-checksums.ts';
import type { Check } from './index.ts';
import { checksumChecks } from './checksum-checks.ts';
import { requiredTools, type Need, type User } from './tool-needs.ts';

/**
 * One check per tool the applicable, opted-in modules and providers require: can it run here, and
 * if not, why. A tool only some providers of a module need is optional for it: the module runs
 * without it. An invocation that gives a feature of its own and cannot run is named on its tool's
 * line; tools with prebuilt packages get a line on the checksums those packages are checked against.
 */
export async function checkModuleTools(
  context: CommandContext,
  tools: ToolSource,
  checksums: EmbeddedChecksums = embeddedChecksums,
): Promise<Check[]> {
  const registry = await loadRegistry(context).catch(() => undefined);
  if (!registry) return [];
  const { ecosystems, ci, modules } = registry;
  const facts = await detectFacts(nodeFileSystem(context.cwd), { ecosystems, ci });
  const config = context.config.repo?.modules ?? {};
  const applicable = modules.filter((module) => module.appliesTo(facts, ecosystems));
  const here = (module: Module) => ({ facts, ecosystems, config: config[module.id] });
  const needs = requiredTools(applicable, here);
  const checks = await Promise.all(needs.map((need) => toolCheck(need, tools)));
  return [
    ...checks,
    ...checksumChecks(
      needs.map((need) => need.tool),
      checksums,
    ),
  ];
}

async function toolCheck({ tool, users, features }: Need, tools: ToolSource): Promise<Check> {
  const missing = await tools.missing(tool);
  if (missing) {
    const detail = [missing, ...consequences(users)].join('; ');
    return { id: 'tool', status: 'warning', detail, fix: `Install ${toolLabel(tool)}` };
  }
  const names = users.map((user) => user.module).join(', ');
  const gaps = await unavailable(features, tools);
  const detail = [`${toolLabel(tool)} for ${names}`, ...gaps].join('; ');
  if (gaps.length === 0) return { id: 'tool', status: 'ok', detail };
  const fix = `Install ${toolLabel(tool)} on the PATH or as this platform's package`;
  return { id: 'tool', status: 'warning', detail, fix };
}

/** `<feature> unavailable: <why>` for each invocation that cannot run here. */
async function unavailable(features: readonly ToolRequirement[], tools: ToolSource) {
  const reasons = await Promise.all(features.map((tool) => tools.missing(tool)));
  return features.flatMap((tool, index) =>
    reasons[index] ? [`${tool.feature} unavailable: ${reasons[index]}`] : [],
  );
}

function consequences(users: readonly User[]): string[] {
  const modules = (optional: boolean) =>
    users.filter((user) => user.optional === optional).map((user) => user.module);
  const [skipped, without] = [modules(false), modules(true)];
  return [
    ...(skipped.length > 0 ? [`${skipped.join(', ')} skipped`] : []),
    ...(without.length > 0 ? [`optional: ${without.join(', ')} runs without it`] : []),
  ];
}
