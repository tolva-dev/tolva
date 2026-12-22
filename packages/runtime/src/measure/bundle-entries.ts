import { createHash } from 'node:crypto';
import type { ArtifactFiles, ToolOutput, ToolRequirement } from '@tolva/core';
import { invocationKey } from '../tools/cache.ts';
import type { RecordedRun } from './recording.ts';

/** The file of one invocation under `tolva-tools/`, named by the invocation's hash. */
export function entryPath(tool: ToolRequirement): string {
  return `${createHash('sha256').update(invocationKey(tool)).digest('hex')}.json`;
}

/** A recorded run as the JSON of its bundle entry. */
export function entryText({ tool, output }: RecordedRun): string {
  const { exitCode, stdout, stderr } = output;
  const logged = stderr === undefined ? {} : { stderr };
  const files = [...output.files.entries()];
  return JSON.stringify({
    tool: tool.name,
    version: tool.version,
    exitCode,
    stdout,
    ...logged,
    files,
  });
}

/** The outputs of a bundle's `tolva-tools/` files, by entry path; unreadable entries are left out. */
export function entryOutputs(files: ArtifactFiles): Map<string, BundledOutput> {
  const parsed = [...files].map(([path, text]) => [path, parseEntry(text)] as const);
  return new Map(parsed.filter((pair): pair is [string, BundledOutput] => pair[1] !== undefined));
}

/** A bundled output and the tool label it was recorded for. */
export interface BundledOutput {
  label: string;
  output: ToolOutput;
}

function parseEntry(text: string): BundledOutput | undefined {
  try {
    const entry = JSON.parse(text) as Record<string, unknown>;
    const { tool, version, exitCode, stdout, stderr, files } = entry;
    if (typeof exitCode !== 'number' || typeof stdout !== 'string' || !Array.isArray(files))
      return undefined;
    const logged = typeof stderr === 'string' ? { stderr } : {};
    const output = { exitCode, stdout, ...logged, files: new Map(files as [string, string][]) };
    return { label: `${String(tool)} ${String(version)}`, output };
  } catch {
    return undefined;
  }
}
