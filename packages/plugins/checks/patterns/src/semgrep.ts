import {
  anchored,
  byteEdit,
  reportedInCi,
  type AnchoredFinding,
  type ByteEdit,
  type FileSystem,
  type LineFinding,
  type Provider,
  type Severity,
  type ToolRequirement,
} from '@tolva/plugin';
import { ruleFiles, ruleIdOf, ruleIds } from './rule-files.ts';

export interface PatternFinding extends LineFinding {
  /** The rule's `metadata.category` is `security`. */
  security: boolean;
  /** The rule's `fix` at this match, as Semgrep's autofix would write it. */
  edits?: ByteEdit[];
}

/**
 * Semgrep at a pinned version from PyPI, with the repository's own rule files only: registry rules
 * need the network. Rules are patterns, so nothing from the repository runs; metrics and the
 * version check are off, and `--oss-only` keeps it from a logged-in Pro engine.
 */
export const semgrepTool: ToolRequirement = {
  name: 'semgrep',
  version: '1.187.0',
  launcher: 'uvx',
  run: ['scan', '--json', '--quiet', '--metrics=off', '--disable-version-check', '--oss-only'],
};

/** Semgrep's matches of the repository's rules, unless CI already reports Semgrep in its SARIF. */
export const semgrep: Provider<AnchoredFinding<PatternFinding>[]> = {
  id: 'semgrep',
  requires: { tools: [semgrepTool] },
  run: async ({ tools, fs, reports }) => {
    const files = await ruleFiles(fs);
    if (files.length === 0 || (await reportedInCi(reports, 'semgrep'))) return [];
    const output = await tools.run(withRules(files));
    if (output.exitCode !== 0) throw new Error(`semgrep exited with ${output.exitCode}`);
    const findings = parseSemgrepJson(output.stdout, await ruleIds(files, fs));
    return anchored(await withEdits(findings, fs), fs);
  },
};

/** A Semgrep match with the byte range a fix replaces, before its edit is read from the file. */
export interface SemgrepMatch extends PatternFinding {
  fix?: { start: number; end: number; text: string };
}

/** The results of `semgrep scan --json`, by the rule ids the repository's files define. */
export function parseSemgrepJson(text: string, ids: readonly string[]): SemgrepMatch[] {
  const { results = [] } = JSON.parse(text) as { results?: SemgrepResult[] };
  return results.map((result) => ({
    path: result.path,
    line: result.start.line,
    code: ruleIdOf(result.check_id, ids),
    message: result.extra.message,
    severity: severities[result.extra.severity] ?? 'low',
    security: result.extra.metadata?.category === 'security',
    ...(result.extra.fix !== undefined && {
      fix: { start: result.start.offset, end: result.end.offset, text: result.extra.fix },
    }),
  }));
}

const severities: Record<string, Severity> = {
  CRITICAL: 'high',
  ERROR: 'high',
  HIGH: 'high',
  WARNING: 'medium',
  MEDIUM: 'medium',
};

function withRules(files: readonly string[]): ToolRequirement {
  const configs = files.flatMap((file) => ['--config', `{root}/${file}`]);
  return { ...semgrepTool, run: [...semgrepTool.run, ...configs, '{root}'] };
}

async function withEdits(matches: SemgrepMatch[], fs: FileSystem): Promise<PatternFinding[]> {
  const paths = [...new Set(matches.filter((match) => match.fix).map((match) => match.path))];
  const texts = new Map(await Promise.all(paths.map(async (p) => [p, await fs.read(p)] as const)));
  return matches.map(({ fix, ...finding }) => {
    const content = texts.get(finding.path);
    if (!fix || content === undefined) return finding;
    return { ...finding, edits: [byteEdit(content, fix.start, fix.end, fix.text)] };
  });
}

interface SemgrepResult {
  check_id: string;
  path: string;
  start: { line: number; offset: number };
  end: { offset: number };
  extra: { message: string; severity: string; fix?: string; metadata?: { category?: string } };
}
