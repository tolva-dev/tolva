import {
  anchored,
  reportedInCi,
  type AnchoredFinding,
  type ByteEdit,
  type LineFinding,
  type Provider,
  type ToolRequirement,
} from '@tolva/plugin';
import { byteEditsAt, type RowColumnEdit } from './row-column.ts';

export interface LintFinding extends LineFinding {
  /** The tool's own fix, when it marks it safe to apply. */
  edits?: ByteEdit[];
}

/**
 * ruff at a pinned version from PyPI. Its configuration (`pyproject.toml`, `ruff.toml`) is TOML
 * read as data and ruff has no plugins, so nothing from the repository runs. `--no-cache` keeps it
 * from writing into the checkout, and `--no-respect-gitignore` from the machine's global gitignore
 * (the checkout holds no ignored files anyway).
 */
export const ruffTool: ToolRequirement = {
  name: 'ruff',
  version: '0.17.6',
  launcher: 'uvx',
  run: [
    'check',
    '--output-format',
    'json',
    '--no-cache',
    '--no-respect-gitignore',
    '--exit-zero',
    '{root}',
  ],
};

/** ruff's findings over the Python files, unless CI already reports ruff in its SARIF. */
export const ruff: Provider<AnchoredFinding<LintFinding>[]> = {
  id: 'ruff',
  appliesTo: (facts) => facts.languages.includes('python'),
  requires: { tools: [ruffTool] },
  run: async ({ tools, fs, reports }) => {
    if (await reportedInCi(reports, 'ruff')) return [];
    const output = await tools.run(ruffTool);
    if (output.exitCode !== 0) throw new Error(`ruff exited with ${output.exitCode}`);
    const findings = parseRuffJson(output.stdout);
    const edited = await byteEditsAt(findings, fs);
    return anchored(edited, fs);
  },
};

/** A ruff finding with its safe fix in rows and columns, before the fix is read against the file. */
export interface RuffFinding extends LineFinding {
  fix?: RowColumnEdit[];
}

/** The findings of `ruff check --output-format json` in files (not notebook cells), with safe fixes. */
export function parseRuffJson(text: string): RuffFinding[] {
  const records = JSON.parse(text) as RuffRecord[];
  return records
    .filter((record) => record.cell === null && record.code !== null)
    .map((record) => ({
      path: record.filename,
      line: record.location.row,
      code: record.code ?? '',
      message: record.message,
      severity: /^(F|E9|B|S)\d/.test(record.code ?? '') ? 'medium' : 'low',
      ...(record.fix?.applicability === 'safe' && { fix: record.fix.edits.map(editOf) }),
    }));
}

function editOf(edit: RuffEdit): RowColumnEdit {
  const { location: start, end_location: end, content } = edit;
  return { start: [start.row, start.column], end: [end.row, end.column], content };
}

interface RuffEdit {
  content: string;
  location: { row: number; column: number };
  end_location: { row: number; column: number };
}

interface RuffRecord {
  cell: number | null;
  code: string | null;
  filename: string;
  message: string;
  location: { row: number; column: number };
  fix: { applicability: string; edits: RuffEdit[] } | null;
}
