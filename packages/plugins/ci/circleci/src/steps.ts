import { ciCommands, type CiCommand } from '@tolva/plugin';

/**
 * A recipe's steps (YAML lines under `steps:`, as `ciStep` writes them) as CircleCI `run` steps.
 * Steps that use an action are dropped: the runtime's image and setup commands stand for them.
 */
export function runSteps(lines: readonly string[]): string[] {
  return ciCommands(lines).flatMap((step) =>
    step.kind === 'comment' ? [`      ${step.text}`] : runStep(step),
  );
}

/** A `run` step running the commands one after another, as one block. */
export function commandStep(name: string, commands: readonly string[], always = false): string[] {
  return runStep({ kind: 'command', name, command: commands.join('\n'), always });
}

function runStep({ name, command, always }: Extract<CiCommand, { kind: 'command' }>): string[] {
  const multiline = command.includes('\n');
  return [
    '      - run:',
    ...(name ? [`          name: ${name}`] : []),
    ...(always ? ['          when: always'] : []),
    ...(multiline
      ? [
          '          command: |',
          ...command.split('\n').map((line) => (line ? `            ${line}` : '')),
        ]
      : [`          command: ${command}`]),
  ];
}
