import type { FileSystem } from './contract.ts';
import type { CommentMarkers } from './ecosystem-checks.ts';
import type { Locked } from './ecosystem.ts';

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

/** A CI step that runs a multi-line script; `always` keeps it running after a failed test step. */
export function ciScript(name: string, script: string[], always = false): string[] {
  return ciStep([
    `name: ${name}`,
    ...(always ? ['if: ${{ !cancelled() }}'] : []),
    'run: |',
    ...script.map((line) => (line ? `  ${line}` : '')),
  ]);
}

/** YAML comment lines between steps, as what a repository must add before a report can be written. */
export function ciComment(lines: string[]): string[] {
  return lines.map((line) => `      # ${line}`);
}

/** Whether any of the files mentions `word`. */
export async function filesMention(
  fs: FileSystem,
  paths: readonly string[],
  word: string,
): Promise<boolean> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return texts.some((text) => text?.includes(word));
}

/** Locked packages without repeats of a name and version, sorted by them; the last repeat stays. */
export function uniqueLocked(entries: Locked[]): Locked[] {
  const byKey = new Map(entries.map((entry) => [`${entry.name} ${entry.version}`, entry]));
  return [...byKey.keys()].toSorted().flatMap((key) => byKey.get(key) ?? []);
}

/** Comments of C-like languages: `//` and `/*`, and `*` opening a line inside a block comment. */
export const cLikeComments: CommentMarkers = { inline: ['//', '/*'], leading: ['*'] };

/** Comments that start with `#`. */
export const hashComments: CommentMarkers = { inline: ['#'] };
