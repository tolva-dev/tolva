import {
  moduleTools,
  optionalTools,
  providerTools,
  toolLabel,
  type Module,
  type ModuleSite,
  type ToolRequirement,
} from '@tolva/core';
import type { ToolUser } from './consequences.ts';

/** One tool by label, the modules that use it, and its invocations that give a `feature` of their own. */
export interface Need {
  tool: ToolRequirement;
  users: ToolUser[];
  features: ToolRequirement[];
}

/** The tools the modules require, one per label. */
export function requiredTools(
  modules: readonly Module[],
  here: (module: Module) => ModuleSite,
): Need[] {
  const pairs = modules.flatMap((module) => {
    const site = here(module);
    const optional = new Set(optionalTools(module, site).map(toolLabel));
    const providers = providerTools(module, site).map(labelsOf);
    return moduleTools(module, site).map((tool) => ({
      tool,
      user: { module: module.id, optional: optional.has(toolLabel(tool)), providers },
    }));
  });
  const byLabel = pairs.reduce((groups, { tool, user }) => {
    const group = groups.get(toolLabel(tool)) ?? { tools: [], users: [] };
    return groups.set(toolLabel(tool), {
      tools: [...group.tools, tool],
      users: [...group.users, user],
    });
  }, new Map<string, { tools: ToolRequirement[]; users: ToolUser[] }>());
  return [...byLabel.values()].map(({ tools, users }) => needOf(tools, distinctUsers(users)));
}

function needOf(tools: ToolRequirement[], users: ToolUser[]): Need {
  const tool = tools.find((each) => each.feature === undefined) ?? (tools[0] as ToolRequirement);
  const others = tools.filter((each) => each.feature !== undefined && each !== tool);
  const features = [...new Map(others.map((each) => [each.feature, each])).values()];
  return { tool, users, features };
}

/** One user per module: two providers of a module may run the same tool. */
function distinctUsers(users: readonly ToolUser[]): ToolUser[] {
  return [...new Map(users.map((user) => [user.module, user])).values()];
}

/** A provider's distinct tool labels: invocations of one tool share a label. */
function labelsOf(tools: readonly ToolRequirement[]): string[] {
  return [...new Set(tools.map(toolLabel))];
}
