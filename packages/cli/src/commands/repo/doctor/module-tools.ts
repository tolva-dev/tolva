import {
  detectFacts,
  moduleTools,
  toolLabel,
  type Module,
  type ToolRequirement,
  type ToolSource,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { Check } from './index.ts';

/**
 * One check per tool the applicable, opted-in modules and providers require: can it run here, and
 * if not, why.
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
  const needs = requiredTools(applicable, (module) => moduleTools(module, here(module)));
  return Promise.all(needs.map((need) => toolCheck(need, tools)));
}

interface Need {
  tool: ToolRequirement;
  modules: string[];
}

function requiredTools(
  modules: readonly Module[],
  toolsOf: (module: Module) => ToolRequirement[],
): Need[] {
  const pairs = modules.flatMap((module) =>
    toolsOf(module).map((tool) => ({ tool, module: module.id })),
  );
  const byLabel = pairs.reduce((needs, { tool, module }) => {
    const label = toolLabel(tool);
    const users = needs.get(label)?.modules ?? [];
    return needs.set(label, { tool, modules: [...users, module] });
  }, new Map<string, Need>());
  return [...byLabel.values()];
}

async function toolCheck({ tool, modules }: Need, tools: ToolSource): Promise<Check> {
  const missing = await tools.missing(tool);
  const users = modules.join(', ');
  if (!missing) return { id: 'tool', status: 'ok', detail: `${toolLabel(tool)} for ${users}` };
  const detail = `${missing}; ${users} skipped`;
  return { id: 'tool', status: 'warning', detail, fix: `Install ${toolLabel(tool)}` };
}
