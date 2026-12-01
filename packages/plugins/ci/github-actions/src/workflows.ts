import type { Provider } from '@tolva/core';
import { parse } from 'yaml';

export interface Workflow {
  path: string;
  lines: string[];
  document: Record<string, unknown> | undefined;
}

/** The workflow files of a repository. */
export const workflowGlob = '.github/workflows/*.{yml,yaml}';

export const workflows: Provider<Workflow[]> = {
  id: 'github-workflows',
  async run({ fs }) {
    const paths = await fs.glob(workflowGlob);
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => toWorkflow(path, texts[index] ?? ''));
  },
};

export function lineOf(workflow: Workflow, pattern: RegExp): number {
  const index = workflow.lines.findIndex((line) => pattern.test(line));
  return index === -1 ? 1 : index + 1;
}

function toWorkflow(path: string, text: string): Workflow {
  return { path, lines: text.split('\n'), document: parseDocument(text) };
}

function parseDocument(text: string): Record<string, unknown> | undefined {
  try {
    const document: unknown = parse(text);
    return typeof document === 'object' && document !== null
      ? (document as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
