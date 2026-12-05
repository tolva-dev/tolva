import { ciCommands, type CiCommand } from './ci-commands.ts';
import type { WorkflowRecipe } from './providers.ts';

/**
 * A recipe's steps as the `script` and `after-script` items of a CI job written at `indent` spaces:
 * steps that run after a failure go after, comments stay where they were, actions drop out.
 */
export function ciScripts(lines: readonly string[], indent: number) {
  const commands = ciCommands(lines);
  const always = (step: CiCommand) => step.kind === 'command' && step.always;
  const linesOf = (step: CiCommand) => scriptLines(step, indent);
  return {
    script: commands.filter((step) => !always(step)).flatMap(linesOf),
    after: commands.filter(always).flatMap(linesOf),
  };
}

/** One shell command as a list item at `indent` spaces, a block when it spans lines or needs quotes. */
export function ciScriptItem(command: string, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (!command.includes('\n') && !needsQuotes(command)) return [`${pad}- ${command}`];
  return [`${pad}- |`, ...command.split('\n').map((line) => (line ? `${pad}  ${line}` : ''))];
}

/** The recipe's reports, each with the command copying it under its contract artifact's name. */
export function reportCopies({ reports, licenses }: Pick<WorkflowRecipe, 'reports' | 'licenses'>) {
  const kept: [string | undefined, string][] = [
    [reports.lcov, 'tolva-coverage'],
    [reports.junit, 'tolva-tests'],
    [licenses?.path, 'tolva-sbom'],
  ];
  return kept.flatMap(([path, artifact]) =>
    path ? [{ artifact, copy: `mkdir -p ${artifact} && cp ${path} ${artifact}/ || true` }] : [],
  );
}

/** The runtime's setup commands for an image that runs as root. */
export function asRoot(commands: readonly string[]): string[] {
  return commands.map((command) => command.replace(/^sudo\s+/, ''));
}

function scriptLines(step: CiCommand, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (step.kind === 'comment') return [`${pad}${step.text}`];
  return [...(step.name ? [`${pad}# ${step.name}`] : []), ...ciScriptItem(step.command, indent)];
}

/** Plain YAML scalars may not start with an indicator or hold `: ` or ` #`. */
function needsQuotes(command: string): boolean {
  return /^[-?:,[\]{}#&*!|>'"%@`]/.test(command) || /: | #/.test(command);
}
