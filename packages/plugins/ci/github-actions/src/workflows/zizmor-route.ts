import { createHash } from 'node:crypto';
import type { FileSystem } from '@tolva/plugin';
import { parse } from 'yaml';

/** One key or list index of zizmor's route to a place in the YAML. */
export type RouteSegment = string | number;

/**
 * Each finding with `anchor`: its route with every step index replaced by what the step is, so
 * adding, removing, or reordering steps keeps the anchor of a finding on another step.
 */
export async function anchoredRoutes<Finding extends { path: string; segments: RouteSegment[] }>(
  findings: readonly Finding[],
  fs: FileSystem,
): Promise<(Finding & { anchor: string })[]> {
  const paths = [...new Set(findings.map((finding) => finding.path))];
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  const documents = new Map(paths.map((path, index) => [path, documentOf(texts[index])]));
  return findings.map((finding) => ({
    ...finding,
    anchor: routeText(finding.segments, documents.get(finding.path)),
  }));
}

/**
 * The route as text, such as `jobs.test.steps[uses:actions/checkout#1].with`: an index into a
 * `steps` list names the step by its id, else its name, else its action without the ref, else a
 * digest of its script, with its occurrence among the job's steps of that identity. Without the
 * document, or for a step with none of them, the index stays.
 */
export function routeText(segments: readonly RouteSegment[], document?: unknown): string {
  return segments
    .map((segment, index) => partOf(segments.slice(0, index), segment, document))
    .join('')
    .replace(/^\./, '');
}

function partOf(parents: readonly RouteSegment[], segment: RouteSegment, document: unknown) {
  if (typeof segment === 'string') return `.${segment}`;
  const steps = parents.at(-1) === 'steps' ? valueAt(document, parents) : undefined;
  const identity = Array.isArray(steps) ? occurrence(steps, segment) : undefined;
  return `[${identity ?? segment}]`;
}

function occurrence(steps: readonly unknown[], index: number): string | undefined {
  const identity = stepIdentity(steps[index]);
  if (identity === undefined) return undefined;
  const before = steps.slice(0, index).filter((step) => stepIdentity(step) === identity);
  return `${identity}#${before.length + 1}`;
}

/** What a step is, independent of where it sits: its id, its name, its action, or its script. */
export function stepIdentity(step: unknown): string | undefined {
  const { id, name, uses, run } = (step ?? {}) as Record<string, unknown>;
  if (typeof id === 'string') return `id:${id}`;
  if (typeof name === 'string') return `name:${name}`;
  if (typeof uses === 'string') return `uses:${uses.split('@')[0]}`;
  if (typeof run === 'string') return `run:${digest(run)}`;
  return undefined;
}

function valueAt(document: unknown, segments: readonly RouteSegment[]): unknown {
  return segments.reduce<unknown>(
    (node, segment) => (node as Record<RouteSegment, unknown> | undefined)?.[segment],
    document,
  );
}

function documentOf(text: string | undefined): unknown {
  try {
    return text === undefined ? undefined : parse(text);
  } catch {
    return undefined;
  }
}

function digest(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}
