import { detectFacts, type PackageManagerCommands } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { Check } from './index.ts';

/** One check per package manager of the repository whose fixes run a command: is its tool installed. */
export async function checkFixTools(context: CommandContext): Promise<Check[]> {
  const registry = await loadRegistry(context).catch(() => undefined);
  if (!registry) return [];
  const { ecosystems, ci } = registry;
  const facts = await detectFacts(nodeFileSystem(context.cwd), { ecosystems, ci });
  return ecosystems
    .flatMap((ecosystem) => ecosystem.commands ?? [])
    .filter((commands) => facts.packageManagers.includes(commands.packageManager))
    .map((commands) => toolCheck(commands, context));
}

function toolCheck({ packageManager, tool }: PackageManagerCommands, { system }: CommandContext) {
  if (system.commandExists(tool))
    return {
      id: 'fix-tool',
      status: 'ok',
      detail: `${tool} found for ${packageManager} fixes`,
    } satisfies Check;
  return {
    id: 'fix-tool',
    status: 'warning',
    detail: `${tool} not found; ${packageManager} fixes are skipped`,
    fix: `Install ${tool}`,
  } satisfies Check;
}
