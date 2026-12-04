import { ciCommands, type CiCommand } from '@tolva/plugin';

/**
 * A recipe's steps as the `script` and `after_script` of a GitLab job: steps that run after a
 * failure go to `after_script`, comments stay where they were, and steps using an action drop out.
 */
export function scripts(lines: readonly string[]): { script: string[]; after: string[] } {
  const commands = ciCommands(lines);
  const always = (step: CiCommand) => step.kind === 'command' && step.always;
  return {
    script: commands.filter((step) => !always(step)).flatMap(scriptLines),
    after: commands.filter(always).flatMap(scriptLines),
  };
}

/** One shell command as a list item of `script`, a block when it spans lines. */
export function scriptItem(command: string): string[] {
  if (!command.includes('\n') && !needsQuotes(command)) return [`    - ${command}`];
  return ['    - |', ...command.split('\n').map((line) => (line ? `      ${line}` : ''))];
}

/** The runtime's setup commands for an image that runs as root. */
export function asRoot(commands: readonly string[]): string[] {
  return commands.map((command) => command.replace(/^sudo\s+/, ''));
}

function scriptLines(step: CiCommand): string[] {
  if (step.kind === 'comment') return [`    ${step.text}`];
  return [...(step.name ? [`    # ${step.name}`] : []), ...scriptItem(step.command)];
}

/** Plain YAML scalars may not start with an indicator or hold `: ` or ` #`. */
function needsQuotes(command: string): boolean {
  return /^[-?:,[\]{}#&*!|>'"%@`]/.test(command) || /: | #/.test(command);
}
