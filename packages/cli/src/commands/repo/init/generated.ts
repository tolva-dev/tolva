import { createHash } from 'node:crypto';
import type { FileChange } from '../../../runtime/git/git-commit.ts';

/** Whether a stamped file still holds exactly what tolva wrote. */
export type GeneratedState = 'untouched' | 'edited';

/** Whether tolva writes the file whole: the purpose and the CI workflow, not config or knowledge. */
export function wholeFile(path: string, workflow: FileChange | undefined): boolean {
  return path === purposePath || path === workflow?.path;
}

/**
 * The whole files `--update` may rewrite: the workflow, and the purpose only when an agent drafted
 * a new one, so a drafted purpose nobody edited is never replaced by the template.
 */
export function refreshable(
  files: readonly FileChange[],
  workflow: FileChange | undefined,
  draftedPurpose: boolean,
): FileChange[] {
  return files.filter(
    (file) => file.path === workflow?.path || (draftedPurpose && file.path === purposePath),
  );
}

const purposePath = '.tolva/purpose.md';

/** What `repo:init --update` does to a file tolva wrote whole: the purpose or the workflow. */
export type GeneratedRefresh =
  | { kind: 'refreshed'; content: string }
  | { kind: 'unchanged' }
  | { kind: 'edited' }
  | { kind: 'missing' };

/**
 * Pure: the fresh file, stamped, while the current one is still exactly what tolva wrote. A file
 * the owner edited (or one written before stamps) is theirs, and one they removed stays removed.
 */
export function refreshGenerated(current: string | undefined, fresh: FileChange): GeneratedRefresh {
  if (current === undefined) return { kind: 'missing' };
  if (generatedState(current) === 'edited') return { kind: 'edited' };
  const { content } = stampGenerated(fresh);
  return content === current ? { kind: 'unchanged' } : { kind: 'refreshed', content };
}

/**
 * Pure: the file with a last line naming the digest of the rest, a comment in its own syntax, so
 * `repo:init --update` can tell tolva's text from the owner's.
 */
export function stampGenerated(file: FileChange): FileChange {
  const body = file.content.replace(/\n*$/, '\n');
  return { ...file, content: `${body}${stampLine(file.path, digestOf(body))}\n` };
}

/** Pure: `untouched` when the last line is a stamp whose digest matches the rest; else `edited`. */
export function generatedState(content: string): GeneratedState {
  const lines = content.replace(/\n$/, '').split('\n');
  const stamp = stampPattern.exec(lines.at(-1) ?? '');
  const body = `${lines.slice(0, -1).join('\n')}\n`;
  return stamp && stamp[1] === digestOf(body) ? 'untouched' : 'edited';
}

const stampPattern = /^(?:#|<!--) tolva:generated ([0-9a-f]{16})(?: -->)?$/;

function stampLine(path: string, digest: string): string {
  return path.endsWith('.md')
    ? `<!-- tolva:generated ${digest} -->`
    : `# tolva:generated ${digest}`;
}

function digestOf(body: string): string {
  return createHash('sha256').update(body).digest('hex').slice(0, 16);
}
