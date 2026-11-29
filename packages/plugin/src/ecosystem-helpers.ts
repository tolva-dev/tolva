/** Numeric parts of a version, as `['3', '12', '1']` for `v3.12.1`. */
export function versionParts(version: string): string[] {
  return version.replace(/^v/, '').split(/[.\-+_]/);
}

/** The major release line, as `22` for `22.4.1`. */
export function majorLine(version: string): string | undefined {
  const [first = ''] = versionParts(version);
  return /^\d+$/.test(first) ? first : undefined;
}

/** The minor release line, as `3.12` for `3.12.1`. */
export function minorLine(version: string): string | undefined {
  const [a = '', b = ''] = versionParts(version);
  return /^\d+$/.test(a) && /^\d+$/.test(b) ? `${a}.${b}` : undefined;
}

/** The rest of the first line that starts with `prefix`, trimmed. */
export function valueAfter(text: string, prefix: string): string | undefined {
  return text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith(prefix))
    ?.slice(prefix.length)
    .trim();
}

/** One CI step as YAML lines under `steps:`. */
export function ciStep(lines: string[]): string[] {
  return lines.map((line, index) => `${index === 0 ? '      - ' : '        '}${line}`);
}

/** A CI step that runs one command. */
export function ciRun(name: string, command: string): string[] {
  return ciStep([`name: ${name}`, `run: ${command}`]);
}
