/**
 * A recipe's steps (YAML lines under `steps:`, as `ciStep` writes them) as CircleCI `run` steps.
 * Steps that use an action are dropped: the runtime's image and setup commands stand for them.
 */
export function runSteps(lines: readonly string[]): string[] {
  return groups(lines).flatMap((group) => (isComment(group) ? group : runStep(fieldsOf(group))));
}

/** A `run` step running the commands one after another, as one block. */
export function commandStep(name: string, commands: readonly string[], always = false): string[] {
  return runStep({ name, command: commands.join('\n'), always, uses: false });
}

interface Fields {
  name?: string | undefined;
  command?: string | undefined;
  always: boolean;
  uses: boolean;
}

const stepStart = /^ {6}- /;

function groups(lines: readonly string[]): string[][] {
  return lines.reduce<string[][]>((all, line) => {
    const last = all.at(-1);
    if (stepStart.test(line) || isComment([line]) || !last || isComment(last)) all.push([line]);
    else last.push(line);
    return all;
  }, []);
}

function isComment(group: readonly string[]): boolean {
  return group.length === 1 && /^\s*#/.test(group[0] ?? '');
}

function fieldsOf(group: readonly string[]): Fields {
  const lines = group.map((line) => line.slice(8));
  const value = (key: string) =>
    lines.find((line) => line.startsWith(`${key}: `))?.slice(key.length + 2);
  const run = value('run');
  const block = run === '|' ? lines.slice(lines.indexOf('run: |') + 1).filter(isBlockLine) : [];
  return {
    name: value('name'),
    command: run === '|' ? block.map((line) => line.slice(2)).join('\n') : run,
    always: /cancelled\(\)|always\(\)/.test(value('if') ?? ''),
    uses: value('uses') !== undefined,
  };
}

function isBlockLine(line: string): boolean {
  return line === '' || line.startsWith('  ');
}

function runStep({ name, command, always, uses }: Fields): string[] {
  if (uses || command === undefined) return [];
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
