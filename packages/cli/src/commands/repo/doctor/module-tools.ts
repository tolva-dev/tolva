import {
  detectFacts,
  moduleTools,
  optionalTools,
  providerTools,
  toolLabel,
  type Module,
  type ModuleSite,
  type ToolRequirement,
  type ToolSource,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { consequences, type ToolUser } from './consequences.ts';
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
  const needs = requiredTools(applicable, here);
  const missing = await Promise.all(needs.map((need) => tools.missing(need.tool)));
  const absent = new Set(needs.filter((_, i) => missing[i]).map((need) => toolLabel(need.tool)));
  return needs.map((need, i) => toolCheck(need, missing[i], absent));
}

interface Need {
  tool: ToolRequirement;
  users: ToolUser[];
}

function requiredTools(modules: readonly Module[], here: (module: Module) => ModuleSite): Need[] {
  const pairs = modules.flatMap((module) => {
    const site = here(module);
    const alternatives = optionalTools(module, site).map(toolLabel);
    const providers = providerTools(module, site).map((tools) => tools.map(toolLabel));
    return moduleTools(module, site).map((tool) => ({
      tool,
      user: {
        module: module.id,
        optional: alternatives.includes(toolLabel(tool)),
        providers,
        alternatives,
      },
    }));
  });
  const byLabel = pairs.reduce((needs, { tool, user }) => {
    const label = toolLabel(tool);
    const users = needs.get(label)?.users ?? [];
    return needs.set(label, { tool, users: [...users, user] });
  }, new Map<string, Need>());
  return [...byLabel.values()];
}

function toolCheck(
  { tool, users }: Need,
  missing: string | undefined,
  absent: ReadonlySet<string>,
): Check {
  const names = users.map((user) => user.module).join(', ');
  if (!missing) return { id: 'tool', status: 'ok', detail: `${toolLabel(tool)} for ${names}` };
  const detail = [missing, ...consequences(users, absent)].join('; ');
  return { id: 'tool', status: 'warning', detail, fix: `Install ${toolLabel(tool)}` };
}
