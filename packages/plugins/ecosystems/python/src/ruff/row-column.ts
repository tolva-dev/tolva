import { byteEdit, type ByteEdit, type FileSystem, type LineFinding } from '@tolva/plugin';

/** An edit between two 1-based [row, column] positions, columns counted in characters. */
export interface RowColumnEdit {
  start: [number, number];
  end: [number, number];
  content: string;
}

/** Each finding with its row and column fix as byte edits of the file as it is now. */
export async function byteEditsAt<Finding extends LineFinding & { fix?: RowColumnEdit[] }>(
  findings: readonly Finding[],
  fs: FileSystem,
): Promise<(Omit<Finding, 'fix'> & { edits?: ByteEdit[] })[]> {
  const paths = [...new Set(findings.filter((f) => f.fix).map((f) => f.path))];
  const texts = new Map(await Promise.all(paths.map(async (p) => [p, await fs.read(p)] as const)));
  return findings.map(({ fix, ...finding }) => {
    const content = texts.get(finding.path);
    if (!fix || content === undefined) return finding;
    return { ...finding, edits: fix.map((edit) => toBytes(content, edit)) };
  });
}

/** The byte offset of a 1-based row and character column of the content. */
export function byteOffset(content: string, [row, column]: [number, number]): number {
  const lines = content.split('\n');
  const before = lines.slice(0, row - 1).reduce((sum, line) => sum + byteLength(line) + 1, 0);
  const characters = [...(lines[row - 1] ?? '')].slice(0, column - 1).join('');
  return before + byteLength(characters);
}

function toBytes(content: string, edit: RowColumnEdit): ByteEdit {
  const start = byteOffset(content, edit.start);
  return byteEdit(content, start, byteOffset(content, edit.end), edit.content);
}

function byteLength(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}
