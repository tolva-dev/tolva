import {
  anchored,
  byteEdit,
  reportedInCi,
  type AnchoredFinding,
  type FileSystem,
  type Provider,
  type Severity,
  type ToolRequirement,
} from '@tolva/plugin';
import type { LintFinding } from './ruff.ts';

/**
 * golangci-lint at a pinned version, as a release binary. `--no-config` keeps the repository's
 * configuration out, since it can load Go plugins (a shared object under a custom linter's `path`),
 * so the default linters run (errcheck, govet, ineffassign, staticcheck, unused). It starts in the
 * checkout, where `go list` finds the module. Loading packages runs no code of the repository (cgo
 * preambles only go through the C compiler, with Go's allow-listed flags). `GOTOOLCHAIN=local`
 * keeps go.mod from choosing a toolchain to download, and unless the owner allows fetching
 * (`tools.fetch`) `GOPROXY=off` keeps `go` from downloading modules: a go.mod that needs a newer
 * Go or a module missing from the cache fails the provider. What it finds depends on the installed
 * Go and the module cache as well as the tree, so a cached run stays valid for a day.
 */
export const golangciLintTool: ToolRequirement = {
  name: 'golangci-lint',
  version: '2.15.0',
  releases: { registry: 'github', name: 'golangci/golangci-lint' },
  launcher: 'binary',
  cwd: 'root',
  env: { GOTOOLCHAIN: 'local' },
  offlineEnv: { GOPROXY: 'off' },
  cacheTtlMs: 24 * 60 * 60_000,
  run: [
    'run',
    '--no-config',
    '--output.json.path=stdout',
    '--show-stats=false',
    '--issues-exit-code=0',
    '--max-issues-per-linter=0',
    '--max-same-issues=0',
    './...',
  ],
};

/** golangci-lint's findings over the Go module, unless CI already reports it in its SARIF. */
export const golangciLint: Provider<AnchoredFinding<LintFinding>[]> = {
  id: 'golangci-lint',
  appliesTo: (facts) => facts.languages.includes('go'),
  requires: { tools: [golangciLintTool] },
  run: async ({ tools, fs, reports }) => {
    if (await reportedInCi(reports, 'golangci-lint')) return [];
    const output = await tools.run(golangciLintTool);
    if (output.exitCode !== 0) throw new Error(failureOf(output.exitCode, output.stderr ?? ''));
    const issues = parseGolangciJson(output.stdout);
    return anchored(await Promise.all(issues.map((issue) => findingOf(issue, fs))), fs);
  },
};

/** One issue of `golangci-lint run --output.json.path=stdout`. */
export interface GolangciIssue {
  linter: string;
  path: string;
  line: number;
  message: string;
  /** The edits of its one suggested fix; an issue with alternatives has none. */
  edits?: { start: number; end: number; text: string }[];
}

/** The issues of golangci-lint's JSON report; a type-check failure or a run error throws. */
export function parseGolangciJson(text: string): GolangciIssue[] {
  const { Issues: issues = [], Report: report } = JSON.parse(text) as GolangciReport;
  const failed = report?.Error ?? issues.find((issue) => issue.FromLinter === 'typecheck')?.Text;
  if (failed) throw new Error(`golangci-lint could not load the packages: ${failed}`);
  return issues.map((issue) => {
    const [only, ...others] = issue.SuggestedFixes ?? [];
    return {
      linter: issue.FromLinter,
      path: issue.Pos.Filename,
      line: issue.Pos.Line,
      message: issue.Text,
      ...(only && others.length === 0 && { edits: only.TextEdits.map(editOf) }),
    };
  });
}

/** Why golangci-lint failed: the message of the last error it logged, else its exit code. */
export function failureOf(exitCode: number, stderr: string): string {
  const messages = [...stderr.matchAll(/level=error msg="((?:[^"\\]|\\.)*)"/g)];
  const last = messages.at(-1)?.[1]?.replaceAll('\\n', ' ').replaceAll('\\"', '"').trim();
  return last ?? `golangci-lint exited with ${exitCode}`;
}

const severities: Record<string, Severity> = {
  errcheck: 'medium',
  govet: 'medium',
  staticcheck: 'medium',
};

async function findingOf(issue: GolangciIssue, fs: FileSystem): Promise<LintFinding> {
  const content = issue.edits && (await fs.read(issue.path));
  const finding = {
    path: issue.path,
    line: issue.line,
    code: issue.linter,
    message: issue.message,
    severity: severities[issue.linter] ?? 'low',
  };
  if (content === undefined || !issue.edits) return finding;
  return { ...finding, edits: issue.edits.map((e) => byteEdit(content, e.start, e.end, e.text)) };
}

function editOf(edit: { Pos: number; End: number; NewText: string }) {
  return { start: edit.Pos, end: edit.End, text: Buffer.from(edit.NewText, 'base64').toString() };
}

interface GolangciReport {
  Issues?: {
    FromLinter: string;
    Text: string;
    Pos: { Filename: string; Line: number };
    SuggestedFixes?: { TextEdits: { Pos: number; End: number; NewText: string }[] }[];
  }[];
  Report?: { Error?: string };
}
