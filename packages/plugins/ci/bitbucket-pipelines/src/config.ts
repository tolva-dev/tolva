import type { Provider } from '@tolva/core';
import { parse } from 'yaml';
import { configPath } from './run.ts';

export interface PipelinesConfig {
  path: string;
  lines: string[];
  document: unknown;
}

/** `bitbucket-pipelines.yml` as lines and, when it parses, as a document with anchors resolved. */
export const pipelinesConfig: Provider<PipelinesConfig | undefined> = {
  id: 'bitbucket-pipelines-config',
  run: async ({ fs }) => configOf(await fs.read(configPath)),
};

function configOf(text: string | undefined): PipelinesConfig | undefined {
  if (text === undefined) return undefined;
  return { path: configPath, lines: text.split('\n'), document: documentOf(text) };
}

/** The 1-based line of the first line holding `text`, or the first line. */
export function lineOf(config: PipelinesConfig, text: string): number {
  return config.lines.findIndex((line) => line.includes(text)) + 1 || 1;
}

/** Every value under the key anywhere in the document, depth first. */
export function valuesOf(document: unknown, key: string): unknown[] {
  if (Array.isArray(document)) return document.flatMap((each) => valuesOf(each, key));
  if (typeof document !== 'object' || document === null) return [];
  return Object.entries(document).flatMap(([name, value]) => [
    ...(name === key ? [value] : []),
    ...valuesOf(value, key),
  ]);
}

function documentOf(text: string): unknown {
  try {
    return parse(text, { logLevel: 'silent', maxAliasCount: -1 });
  } catch {
    return undefined;
  }
}
