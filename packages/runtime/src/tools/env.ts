import { delimiter, isAbsolute, relative } from 'node:path';
import { agentEnv, type Environment } from '@tolva/agents';

/**
 * The environment tools run with: an agent's (no forge credentials), with every PATH entry that is
 * relative or inside one of `roots` dropped, so the repository under review cannot shadow a tool.
 */
export function toolEnv(parent: Environment, roots: readonly string[]): Record<string, string> {
  const env = agentEnv(parent);
  if (env.PATH === undefined) return env;
  const path = env.PATH.split(delimiter)
    .filter((entry) => isAbsolute(entry) && !roots.some((root) => isInside(entry, root)))
    .join(delimiter);
  return { ...env, PATH: path };
}

function isInside(path: string, root: string): boolean {
  const rest = relative(root, path);
  return rest === '' || (!rest.startsWith('..') && !isAbsolute(rest));
}
