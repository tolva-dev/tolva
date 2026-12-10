/** A recipe step as a shell command, for a CI without setup actions; or a comment between steps. */
export type CiCommand =
  | { kind: 'comment'; text: string }
  | { kind: 'command'; name?: string; command: string; always: boolean };

const stepStart = /^ {6}- /;

/**
 * A recipe's steps (YAML lines under `steps:`, as `ciStep` writes them) as shell commands. Steps
 * that use an action are dropped: the CI's runtime image and setup commands stand for them.
 */
export function ciCommands(lines: readonly string[]): CiCommand[] {
  return groups(lines).flatMap((group): CiCommand[] => {
    if (isComment(group)) return [{ kind: 'comment', text: (group[0] ?? '').trim() }];
    const fields = fieldsOf(group);
    return fields ? [fields] : [];
  });
}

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

function fieldsOf(group: readonly string[]): CiCommand | undefined {
  const lines = group.map((line) => line.slice(8));
  const value = (key: string) =>
    lines.find((line) => line.startsWith(`${key}: `))?.slice(key.length + 2);
  const run = value('run');
  if (value('uses') !== undefined || run === undefined) return undefined;
  const block = run === '|' ? lines.slice(lines.indexOf('run: |') + 1).filter(isBlockLine) : [];
  const name = value('name');
  return {
    kind: 'command',
    ...(name !== undefined && { name }),
    command: run === '|' ? block.map((line) => line.slice(2)).join('\n') : run,
    always: /cancelled\(\)|always\(\)/.test(value('if') ?? ''),
  };
}

function isBlockLine(line: string): boolean {
  return line === '' || line.startsWith('  ');
}
