import type { FixStep, FileSystem, Signal } from '@tolva/plugin';
import type { Replacement } from './shellcheck.ts';

/** What a deterministic shellcheck fix needs: the line as shellcheck saw it and its edits. */
export interface LineFix {
  text: string;
  replacements: Replacement[];
}

/**
 * Whether a fix can be applied by columns: shellcheck counts a tab as several columns, so a line
 * with tabs goes to an agent instead.
 */
export function appliesByColumns(text: string): boolean {
  return !text.includes('\t');
}

/**
 * shellcheck's own fix of one finding, applied to its line while the line is still the one
 * shellcheck saw; nothing when the file changed under it.
 */
export async function shellcheckFix(signal: Signal, fs: FileSystem): Promise<FixStep[]> {
  const { path, startLine } = signal.location ?? { path: '' };
  const fix = signal.value.fix as LineFix | undefined;
  const content = path ? await fs.read(path) : undefined;
  if (!fix || !startLine || content === undefined) return [];
  const lines = content.split('\n');
  if (lines[startLine - 1] !== fix.text) return [];
  lines[startLine - 1] = applied(fix.text, fix.replacements);
  return [{ path, content: lines.join('\n') }];
}

/** The line with the edits applied from the last column back, so earlier columns stay valid. */
export function applied(text: string, replacements: readonly Replacement[]): string {
  return replacements
    .toSorted((a, b) => b.column - a.column || b.endColumn - a.endColumn)
    .reduce(
      (line, edit) =>
        line.slice(0, edit.column - 1) + edit.replacement + line.slice(edit.endColumn - 1),
      text,
    );
}
