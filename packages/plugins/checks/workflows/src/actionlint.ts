import {
  anchored,
  firstSentence,
  relativeTo,
  withFiles,
  type AnchoredFinding,
  type LineFinding,
  type Provider,
  type ToolRequirement,
} from '@tolva/plugin';

/**
 * actionlint at a pinned version (a release binary; there is no npm or PyPI package). Its
 * shellcheck and pyflakes integrations are turned off, so the output does not depend on what else
 * the machine has installed.
 */
export const actionlintTool: ToolRequirement = {
  name: 'actionlint',
  version: '1.7.12',
  releases: { registry: 'github', name: 'rhysd/actionlint' },
  launcher: 'binary',
  run: ['-format', '{{json .}}', '-shellcheck=', '-pyflakes=', '-no-color'],
};

export const workflowPattern = '.github/workflows/*.{yml,yaml}';

/** actionlint's errors in every workflow; its exit code 1 means it found some. */
export const actionlint: Provider<AnchoredFinding<LineFinding>[]> = {
  id: 'actionlint',
  requires: { tools: [actionlintTool] },
  run: async ({ tools, fs }) => {
    const paths = await fs.glob(workflowPattern);
    if (paths.length === 0) return [];
    const output = await tools.run(withFiles(actionlintTool, paths));
    if (output.exitCode > 1) throw new Error(`actionlint exited with ${output.exitCode}`);
    return anchored(parseActionlintJson(output.stdout, new Set(paths)), fs);
  },
};

/**
 * The errors of `actionlint -format '{{json .}}'`. actionlint prints paths relative to where it
 * ran, outside the checkout, so each is matched back to the workflow it names.
 */
export function parseActionlintJson(text: string, workflows: ReadonlySet<string>): LineFinding[] {
  const records = JSON.parse(text) as ActionlintRecord[];
  return records.map((record) => ({
    path: relativeTo(record.filepath, workflows) ?? record.filepath,
    line: record.line,
    code: record.kind,
    message: firstSentence(record.message),
    severity: 'medium',
  }));
}

interface ActionlintRecord {
  message: string;
  filepath: string;
  line: number;
  kind: string;
}
