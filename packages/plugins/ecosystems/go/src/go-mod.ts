import type { Locked } from '@tolva/plugin';

const requirement = /^([^\s/]+(?:\/\S+)*)\s+(v\S+)/;

/** The modules go.mod requires, single lines and blocks, without the ones it replaces. */
export function goModRequirements(text: string): Locked[] {
  const replaced = new Set(directives(text, 'replace').map((line) => line.split(/\s+/)[0]));
  return directives(text, 'require').flatMap((line) => {
    const [, name, version] = requirement.exec(line) ?? [];
    return name && version && !replaced.has(name) ? [{ name, version }] : [];
  });
}

/** The lines of one directive, as `require x v1` or each line of `require ( … )`, without it. */
function directives(text: string, verb: string): string[] {
  const lines = text.split('\n').map((line) => line.replace(/\/\/.*$/, '').trim());
  return lines.reduce<{ inBlock: boolean; found: string[] }>(
    ({ inBlock, found }, line) => {
      if (inBlock)
        return line === ')' ? { inBlock: false, found } : { inBlock, found: [...found, line] };
      if (line === `${verb} (`) return { inBlock: true, found };
      const single = line.startsWith(`${verb} `) ? [line.slice(verb.length + 1).trim()] : [];
      return { inBlock: false, found: [...found, ...single] };
    },
    { inBlock: false, found: [] },
  ).found;
}
