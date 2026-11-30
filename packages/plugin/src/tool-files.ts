import type { FileSystem, Severity } from './contract.ts';
import type { ToolRequirement } from './tools.ts';

/** One finding of a linter at a line of a repository file. */
export interface LineFinding {
  path: string;
  line: number;
  /** The tool's rule or check id, such as `DL3008` or `SC2086`. */
  code: string;
  message: string;
  severity: Severity;
}

/**
 * A finding with its line as the file has it, and an anchor that identifies it across commits
 * whatever line it moves to.
 */
export type AnchoredFinding<Finding extends LineFinding> = Finding & {
  text: string;
  anchor: string;
};

/**
 * The tool with repository files appended to its arguments as `{root}/<path>`, for tools that
 * take files rather than a directory; the files are part of the invocation the runner caches by.
 */
export function withFiles(tool: ToolRequirement, paths: readonly string[]): ToolRequirement {
  return { ...tool, run: [...tool.run, ...paths.map((path) => `{root}/${path}`)] };
}

/**
 * Each finding with its anchor: the trimmed text of its line and its occurrence among findings of
 * the same code on equal lines of the file, so inserting lines above it keeps the anchor.
 */
export async function anchored<Finding extends LineFinding>(
  findings: readonly Finding[],
  fs: FileSystem,
): Promise<AnchoredFinding<Finding>[]> {
  const lines = await linesOf([...new Set(findings.map((finding) => finding.path))], fs);
  const seen = new Map<string, number>();
  return findings.map((finding) => {
    const text = lines.get(finding.path)?.[finding.line - 1] ?? '';
    const key = [finding.path, finding.code, text.trim()].join('\u0000');
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    return { ...finding, text, anchor: `${text.trim()}#${occurrence}` };
  });
}

/** The tool's first sentence, for messages that go on to list alternatives or links. */
export function firstSentence(message: string): string {
  const end = message.search(/\.\s/);
  return end === -1 ? message : message.slice(0, end + 1);
}

async function linesOf(paths: string[], fs: FileSystem): Promise<Map<string, string[]>> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return new Map(paths.map((path, index) => [path, (texts[index] ?? '').split('\n')]));
}
