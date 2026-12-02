/** One module that needs a tool, and what the module runs when tools are missing. */
export interface ToolUser {
  module: string;
  /** Whether the module runs other providers without the tool. */
  optional: boolean;
  /** The tool labels of each provider the module would run. */
  providers: string[][];
  /** The labels of the tools the module runs without, any one of which may keep it running. */
  alternatives: string[];
}

/**
 * What a missing tool means for its modules: skipped, run without it, or skipped unless another
 * of its tools is installed, judged by the tools that are missing (`absent`).
 */
export function consequences(users: readonly ToolUser[], absent: ReadonlySet<string>): string[] {
  const stranded = (user: ToolUser) => user.optional && !runs(user, absent);
  const skipped = users.filter((user) => !user.optional).map((user) => user.module);
  const without = users.filter((user) => user.optional && !stranded(user)).map((u) => u.module);
  const needs = users.filter(stranded).map(needsOne);
  return [
    ...(skipped.length > 0 ? [`${skipped.join(', ')} skipped`] : []),
    ...(without.length > 0 ? [`optional: ${without.join(', ')} runs without it`] : []),
    ...needs,
  ];
}

function runs(user: ToolUser, absent: ReadonlySet<string>): boolean {
  return user.providers.some((tools) => tools.every((tool) => !absent.has(tool)));
}

function needsOne(user: ToolUser): string {
  return `${user.module} is skipped: it needs one of ${user.alternatives.join(', ')}`;
}
