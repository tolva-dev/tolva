import type { Provider, ToolRequirement } from '@tolva/plugin';

/** One secret gitleaks found; `preview` is gitleaks' redaction of it, never the secret itself. */
export interface Leak {
  path: string;
  line: number;
  /** The gitleaks rule, such as `slack-webhook-url`. */
  rule: string;
  description: string;
  preview: string;
}

const report = 'gitleaks.json';

/**
 * gitleaks at a pinned version over the checkout (a release binary; there is no npm or PyPI
 * package). It reads files and a `.gitleaks.toml` allow list when the repository has one, and runs
 * nothing from it. Secrets are redacted to their first 15% before they reach the report, so the
 * cached output never holds a whole credential.
 */
export const gitleaksTool: ToolRequirement = {
  name: 'gitleaks',
  version: '8.30.1',
  releases: { registry: 'github', name: 'gitleaks/gitleaks' },
  launcher: 'binary',
  run: [
    'dir',
    '--report-format=json',
    `--report-path={output}/${report}`,
    '--redact=85',
    '--exit-code=0',
    '--no-banner',
    '--log-level=error',
    '{root}',
  ],
};

/** Every secret gitleaks' default rules find in the files of the commit. */
export const gitleaks: Provider<Leak[]> = {
  id: 'gitleaks',
  requires: { tools: [gitleaksTool] },
  run: async ({ tools }) => {
    const output = await tools.run(gitleaksTool);
    const text = output.files.get(report);
    if (output.exitCode !== 0 || text === undefined)
      throw new Error(`gitleaks exited with ${output.exitCode}`);
    return parseGitleaksJson(text);
  },
};

/** The findings of a gitleaks JSON report. */
export function parseGitleaksJson(text: string): Leak[] {
  const records = JSON.parse(text) as GitleaksRecord[];
  return records.map((record) => ({
    path: record.File,
    line: record.StartLine,
    rule: record.RuleID,
    description: record.Description,
    preview: record.Secret,
  }));
}

interface GitleaksRecord {
  File: string;
  StartLine: number;
  RuleID: string;
  Description: string;
  Secret: string;
}
