import type { FixCommand, FixStep } from '../contracts/module.ts';
import type { FixResult } from './fix.ts';

/** A command the fixes asked for, once however many signals asked for it. */
export interface PlannedCommand extends FixCommand {
  fingerprints: string[];
}

export interface CommandOutcome {
  status: 'ran' | 'skipped' | 'failed';
  detail?: string;
}

export function isFixCommand(step: FixStep): step is FixCommand {
  return 'command' in step;
}

export function commandLine({ command, args }: FixCommand): string {
  return [command, ...args].join(' ');
}

/** Adds one signal's commands to the plan, merging commands other signals already asked for. */
export function planCommands(
  planned: Map<string, PlannedCommand>,
  fingerprint: string,
  commands: FixCommand[],
): void {
  commands.forEach(({ command, args }) => {
    const key = [command, ...args].join('\u0000');
    const entry = planned.get(key) ?? { command, args, fingerprints: [] };
    planned.set(key, { ...entry, fingerprints: [...entry.fingerprints, fingerprint] });
  });
}

/** Marks the fixes whose commands were skipped (`unfixable`) or failed (`failed`). */
export function settleCommands(
  results: FixResult[],
  outcomes: { command: PlannedCommand; outcome: CommandOutcome }[],
): FixResult[] {
  return results.map((result) => {
    const missed = outcomes.find(
      ({ command, outcome }) =>
        outcome.status !== 'ran' && command.fingerprints.includes(result.fingerprint),
    );
    if (!missed || result.status !== 'fixed') return result;
    const status = missed.outcome.status === 'skipped' ? 'unfixable' : 'failed';
    return { ...result, status, ...(missed.outcome.detail && { detail: missed.outcome.detail }) };
  });
}
