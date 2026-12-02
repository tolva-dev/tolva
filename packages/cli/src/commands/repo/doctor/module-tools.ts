import {
  detectFacts,
  moduleTools,
  optionalTools,
  toolLabel,
  type Module,
  type ModuleSite,
  type ToolRequirement,
  type ToolSource,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { Check } from './index.ts';

/**
 * One check per tool the applicable, opted-in modules and providers require: can it run here, and
 * if not, why. A tool only some providers of a module need is optional for it: the module runs
 * without it.
 */
export async function checkModuleTools(
  context: CommandContext,
  tools: ToolSource,
): Promise<Check[]> {
  const registry = await loadRegistry(context).catch(() => undefined);
  if (!registry) return [];
  const { ecosystems, ci, modules } = registry;
  const facts = await detectFacts(nodeFileSystem(context.cwd), { ecosystems, ci });
  const config = context.config.repo?.modules ?? {};
  const applicable = modules.filter((module) => module.appliesTo(facts, ecosystems));
  const here = (module: Module) => ({ facts, ecosystems, config: config[module.id] });
  return Promise.all(requiredTools(applicable, here).map((need) => toolCheck(need, tools)));
}

interface User {
  module: string;
  optional: boolean;
}

interface Need {
  tool: ToolRequirement;
  users: User[];
}

function requiredTools(modules: readonly Module[], here: (module: Module) => ModuleSite): Need[] {
  const pairs = modules.flatMap((module) => {
    const optional = new Set(optionalTools(module, here(module)).map(toolLabel));
    return distinct(moduleTools(module, here(module))).map((tool) => ({
      tool,
      user: { module: module.id, optional: optional.has(toolLabel(tool)) },
    }));
  });
  const byLabel = pairs.reduce((needs, { tool, user }) => {
    const label = toolLabel(tool);
    const users = needs.get(label)?.users ?? [];
    return needs.set(label, { tool, users: [...users, user] });
  }, new Map<string, Need>());
  return [...byLabel.values()];
}

/** One requirement per tool label: two providers of a module may run the same tool. */
function distinct(tools: readonly ToolRequirement[]): ToolRequirement[] {
  return [...new Map(tools.map((tool) => [toolLabel(tool), tool])).values()];
}

async function toolCheck({ tool, users }: Need, tools: ToolSource): Promise<Check> {
  const missing = await tools.missing(tool);
  const names = users.map((user) => user.module).join(', ');
  if (!missing) return { id: 'tool', status: 'ok', detail: `${toolLabel(tool)} for ${names}` };
  const detail = [missing, ...consequences(users)].join('; ');
  return { id: 'tool', status: 'warning', detail, fix: `Install ${toolLabel(tool)}` };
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
