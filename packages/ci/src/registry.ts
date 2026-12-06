import type { Command } from '@tolva/runtime/cli/command.ts';
import { lazyCommand, type LazyCommand } from '@tolva/runtime/cli/lazy.ts';
import { commandSpecs } from './command-specs.ts';

type CiCommandName = keyof typeof commandSpecs;

/** The commands a CI job runs, by name; @tolva/cli lists the same entries among its own. */
export const ciCommand: Record<CiCommandName, LazyCommand> = {
  'quality:check': lazyCommand(
    commandSpecs['quality:check'],
    async () => (await import('./commands/quality/check/index.ts')).checkCommand() as Command,
  ),
  'quality:measure': lazyCommand(
    commandSpecs['quality:measure'],
    async () => (await import('./commands/quality/measure/index.ts')).measureCommand() as Command,
  ),
  'quality:record': lazyCommand(
    commandSpecs['quality:record'],
    async () => (await import('./commands/quality/record/index.ts')).recordCommand() as Command,
  ),
  'quality:sbom': lazyCommand(
    commandSpecs['quality:sbom'],
    async () => (await import('./commands/quality/sbom/index.ts')).sbomCommand() as Command,
  ),
  'stage:verify': lazyCommand(
    commandSpecs['stage:verify'],
    async () => (await import('./commands/stage/verify/index.ts')).verifyCommand() as Command,
  ),
};

/** Every command of `tolva-ci`; a command's module is imported the first time it runs. */
export const commands: LazyCommand[] = Object.values(ciCommand);
