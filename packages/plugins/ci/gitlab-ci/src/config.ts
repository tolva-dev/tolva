import type { Provider } from '@tolva/core';
import { parse } from 'yaml';
import { configPath } from './run.ts';

export interface GitLabCiConfig {
  path: string;
  lines: string[];
  document: Record<string, unknown> | undefined;
}

/** `.gitlab-ci.yml` as lines and, when it parses, as a document; GitLab's own tags read as plain values. */
export const gitlabCiConfig: Provider<GitLabCiConfig | undefined> = {
  id: 'gitlab-ci-config',
  async run({ fs }) {
    const text = await fs.read(configPath);
    if (text === undefined) return undefined;
    return { path: configPath, lines: text.split('\n'), document: documentOf(text) };
  },
};

/** The 1-based line of the first line holding `text`, or the first line. */
export function lineOf(config: GitLabCiConfig, text: string): number {
  return config.lines.findIndex((line) => line.includes(text)) + 1 || 1;
}

function documentOf(text: string): Record<string, unknown> | undefined {
  try {
    const document: unknown = parse(text, { logLevel: 'silent' });
    return typeof document === 'object' && document !== null && !Array.isArray(document)
      ? (document as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
