import type { Command } from './runtime/cli/command.ts';
import { lazyCommand, type LazyCommand } from './runtime/cli/lazy.ts';
import { commandSpecs } from './command-specs.ts';

/** Every command; a command's module is imported the first time it runs. */
export const commands: LazyCommand[] = [
  lazyCommand(
    commandSpecs['repo:init'],
    async () => (await import('./commands/repo/init/index.ts')).initCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['repo:status'],
    async () => (await import('./commands/repo/status/index.ts')).statusCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['repo:doctor'],
    async () => (await import('./commands/repo/doctor/index.ts')).doctor as Command,
  ),
  lazyCommand(
    commandSpecs['repo:modules'],
    async () => (await import('./commands/repo/modules/index.ts')).modulesCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['repo:ledger'],
    async () => (await import('./commands/repo/ledger/index.ts')).ledgerCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['repo:decisions'],
    async () => (await import('./commands/repo/decisions/index.ts')).decisionsCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['repo:triage'],
    async () => (await import('./commands/repo/triage/index.ts')).triageCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['purpose:show'],
    async () => (await import('./commands/purpose/show/index.ts')).purposeShow as Command,
  ),
  lazyCommand(
    commandSpecs['feature:list'],
    async () => (await import('./commands/feature/list/index.ts')).featureListCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['feature:show'],
    async () => (await import('./commands/feature/show/index.ts')).featureShowCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['feature:cases'],
    async () =>
      (await import('./commands/feature/cases/index.ts')).featureCasesCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['feature:propose'],
    async () =>
      (await import('./commands/feature/propose/index.ts')).featureProposeCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['feature:retire'],
    async () =>
      (await import('./commands/feature/retire/index.ts')).featureRetireCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['feature:promote'],
    async () =>
      (await import('./commands/feature/promote/index.ts')).featurePromoteCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['quality:check'],
    async () => (await import('./commands/quality/check/index.ts')).checkCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['quality:fix'],
    async () => (await import('./commands/quality/fix/index.ts')).fixCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:build'],
    async () => (await import('./commands/stage/build/index.ts')).buildCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:improve'],
    async () => (await import('./commands/stage/improve/index.ts')).improveCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:learn'],
    async () => (await import('./commands/stage/learn/index.ts')).learnCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:release'],
    async () => (await import('./commands/stage/release/index.ts')).releaseCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['quality:measure'],
    async () => (await import('./commands/quality/measure/index.ts')).measureCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['quality:record'],
    async () => (await import('./commands/quality/record/index.ts')).recordCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['quality:sbom'],
    async () => (await import('./commands/quality/sbom/index.ts')).sbomCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['quality:tradeoff'],
    async () => (await import('./commands/quality/tradeoff/index.ts')).tradeoffCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:verify'],
    async () => (await import('./commands/stage/verify/index.ts')).verifyCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:review'],
    async () => (await import('./commands/stage/review/index.ts')).reviewCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:revise'],
    async () => (await import('./commands/stage/revise/index.ts')).reviseCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:land'],
    async () => (await import('./commands/stage/land/index.ts')).landCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['stage:decide'],
    async () => (await import('./commands/stage/decide/index.ts')).decideCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:daemon'],
    async () => (await import('./commands/operate/daemon/index.ts')).daemonCommand as Command,
  ),
  lazyCommand(
    commandSpecs['operate:log'],
    async () => (await import('./commands/operate/log/index.ts')).logCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:rates'],
    async () => (await import('./commands/operate/rates/index.ts')).ratesCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:usage'],
    async () => (await import('./commands/operate/usage/index.ts')).usageCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:status'],
    async () =>
      (await import('./commands/operate/status/index.ts')).daemonStatusCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:prune'],
    async () => (await import('./commands/operate/prune/index.ts')).pruneCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:indicators'],
    async () =>
      (await import('./commands/operate/indicators/index.ts')).indicatorsCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:features'],
    async () => (await import('./commands/operate/features/index.ts')).featuresCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:decisions'],
    async () =>
      (await import('./commands/operate/decisions/index.ts')).openDecisionsCommand() as Command,
  ),
  lazyCommand(
    commandSpecs['operate:serve'],
    async () => (await import('./commands/operate/serve/index.ts')).serveCommand as Command,
  ),
  lazyCommand(
    commandSpecs['operate:app'],
    async () => (await import('./commands/operate/app/index.ts')).appCommand() as Command,
  ),
];
