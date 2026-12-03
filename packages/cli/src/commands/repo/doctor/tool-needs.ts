import {
  moduleTools,
  optionalTools,
  toolLabel,
  type Module,
  type ModuleSite,
  type ToolRequirement,
} from '@tolva/core';

export interface User {
  module: string;
  optional: boolean;
}

/** One tool by label, the modules that use it, and its invocations that give a `feature` of their own. */
export interface Need {
  tool: ToolRequirement;
  users: User[];
  features: ToolRequirement[];
}

/** The tools the modules require, one per label. */
export function requiredTools(
  modules: readonly Module[],
  here: (module: Module) => ModuleSite,
): Need[] {
  const pairs = modules.flatMap((module) => {
    const optional = new Set(optionalTools(module, here(module)).map(toolLabel));
    return moduleTools(module, here(module)).map((tool) => ({
      tool,
      user: { module: module.id, optional: optional.has(toolLabel(tool)) },
    }));
  });
  const byLabel = pairs.reduce((groups, { tool, user }) => {
    const group = groups.get(toolLabel(tool)) ?? { tools: [], users: [] };
    return groups.set(toolLabel(tool), {
      tools: [...group.tools, tool],
      users: [...group.users, user],
    });
  }, new Map<string, { tools: ToolRequirement[]; users: User[] }>());
  return [...byLabel.values()].map(({ tools, users }) => needOf(tools, distinctUsers(users)));
}

function needOf(tools: ToolRequirement[], users: User[]): Need {
  const tool = tools.find((each) => each.feature === undefined) ?? (tools[0] as ToolRequirement);
  const others = tools.filter((each) => each.feature !== undefined && each !== tool);
  const features = [...new Map(others.map((each) => [each.feature, each])).values()];
  return { tool, users, features };
}

/** One user per module: two providers of a module may run the same tool. */
function distinctUsers(users: readonly User[]): User[] {
  return [...new Map(users.map((user) => [user.module, user])).values()];
}
