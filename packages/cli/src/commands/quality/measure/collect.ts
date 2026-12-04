import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { ArtifactFiles, ArtifactSource, Producer, ProducerInput } from '@tolva/core';
import { directoryArtifacts } from '../../../runtime/forge/artifacts.ts';

/** Where repository-side reports are looked for, in order; `checkout` only for the working tree. */
export interface ReportSources {
  given?: ArtifactSource;
  checkout?: string;
  ci?: () => Promise<ArtifactSource>;
}

export interface Collected {
  producer: Producer;
  files?: ArtifactFiles;
  /** Where the files came from, or why there were none. */
  from: string;
}

/** Each repository-side producer's artifact from the first source that has it. */
export function collectReports(
  producers: readonly Producer[],
  input: ProducerInput,
  sources: ReportSources,
): Promise<Collected[]> {
  return Promise.all(producers.map((producer) => collectOne(producer, input, sources)));
}

async function collectOne(producer: Producer, input: ProducerInput, sources: ReportSources) {
  const name = producer.artifact.name;
  const given = await sources.given?.get(name);
  if (given) return { producer, files: given, from: '--artifacts' };
  const paths = sources.checkout ? ((await producer.reports?.(input)) ?? []) : [];
  const local = await firstReport(sources.checkout ?? '', paths);
  if (local) return { producer, files: local.files, from: local.path };
  const ci = await (await sources.ci?.())?.get(name).catch(() => undefined);
  if (ci) return { producer, files: ci, from: 'CI' };
  return { producer, from: missingReason(name, paths, Boolean(sources.ci)) };
}

async function firstReport(root: string, paths: readonly string[]) {
  const found = await Promise.all(paths.map((path) => reportAt(root, path)));
  const index = found.findIndex((files) => files !== undefined);
  return index < 0 ? undefined : { path: paths[index] ?? '', files: found[index] as ArtifactFiles };
}

/** A report file by its name, or every file of a report directory by its path inside it. */
async function reportAt(root: string, path: string): Promise<ArtifactFiles | undefined> {
  const inside = await directoryArtifacts(root).get(path);
  if (inside && inside.size > 0) return inside;
  const text = await readFile(join(root, path), 'utf8').catch(() => undefined);
  return text === undefined ? undefined : new Map([[basename(path), text]]);
}

function missingReason(name: string, paths: readonly string[], ci: boolean): string {
  const looked = [...paths, ...(ci ? ['the commit’s CI artifacts'] : [])];
  return looked.length > 0
    ? `no ${name} report in ${looked.join(', ')}`
    : `no ${name} report given (--artifacts)`;
}
