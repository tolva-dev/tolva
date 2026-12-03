import {
  anchored,
  isGenerated,
  withFiles,
  type AnchoredFinding,
  type LineFinding,
  type Provider,
  type Severity,
  type ToolRequirement,
} from '@tolva/plugin';

/** One edit of shellcheck's fix within a line: columns are 1-based, the end exclusive. */
export interface Replacement {
  column: number;
  endColumn: number;
  replacement: string;
}

export interface ShellFinding extends LineFinding {
  /** shellcheck's fix, when it offers one that stays on the finding's line. */
  replacements?: Replacement[];
}

/**
 * shellcheck at a pinned version, as a release binary: the `shellcheck-py` wheel on PyPI carries
 * its own version numbers, which the pin cannot name. It parses scripts and runs nothing from them.
 */
export const shellcheckTool: ToolRequirement = {
  name: 'shellcheck',
  version: '0.11.0',
  releases: { registry: 'github', name: 'koalaman/shellcheck' },
  launcher: 'binary',
  run: ['-f', 'json1'],
};

const levels: Record<string, Severity> = { error: 'high', warning: 'medium' };

/** shellcheck's findings over every `.sh` and `.bash` script; its exit code 1 means it found some. */
export const shellcheck: Provider<AnchoredFinding<ShellFinding>[]> = {
  id: 'shellcheck',
  requires: { tools: [shellcheckTool] },
  run: async ({ tools, fs, ecosystems }) => {
    const paths = (await fs.glob('**/*.{sh,bash}')).filter(
      (path) => !isGenerated(path, ecosystems),
    );
    if (paths.length === 0) return [];
    const output = await tools.run(withFiles(shellcheckTool, paths));
    if (output.exitCode > 1) throw new Error(`shellcheck exited with ${output.exitCode}`);
    return anchored(parseShellcheckJson(output.stdout), fs);
  },
};

/** The comments of `shellcheck -f json1`, with each fix that edits only the comment's line. */
export function parseShellcheckJson(text: string): ShellFinding[] {
  const { comments = [] } = JSON.parse(text) as { comments?: ShellcheckComment[] };
  return comments.map((comment) => {
    const replacements = sameLine(comment);
    return {
      path: comment.file,
      line: comment.line,
      code: `SC${comment.code}`,
      message: comment.message,
      severity: levels[comment.level] ?? 'low',
      ...(replacements && { replacements }),
    };
  });
}

function sameLine({ line, fix }: ShellcheckComment): Replacement[] | undefined {
  const edits = fix?.replacements ?? [];
  if (edits.length === 0 || edits.some((each) => each.line !== line || each.endLine !== line))
    return undefined;
  return edits.map(({ column, endColumn, replacement }) => ({ column, endColumn, replacement }));
}

interface ShellcheckComment {
  file: string;
  line: number;
  level: string;
  code: number;
  message: string;
  fix: { replacements: (Replacement & { line: number; endLine: number })[] } | null;
}
