import type { ProducerSide } from '../contracts/plugin.ts';

/** The CI artifact a measure job uploads its bundle as, and the manifest file at the bundle's root. */
export const bundleArtifact = 'tolva-measure';
export const manifestFile = 'tolva-measure.json';
export const bundleVersion = 1;

/** `tolva-measure.json`: what was measured, by which producers, and the digests of what they wrote. */
export interface BundleManifest {
  version: number;
  /** The tolva that measured, so a consumer can tell bundles of another release apart. */
  tolva: string;
  commit: string;
  tree: string;
  /** Whether the working tree had changes the commit does not hold. */
  dirty: boolean;
  producers: ProducerRecord[];
  artifacts: ArtifactRecord[];
}

export interface ProducerRecord {
  id: string;
  side: ProducerSide;
  artifact: string;
  version?: string;
  durationMs: number;
  status: 'ran' | 'skipped';
  /** Why it was skipped. */
  reason?: string;
  /** Where a repository-side report was found: `--artifacts`, a path in the checkout, or `CI`. */
  source?: string;
}

export interface ArtifactRecord {
  name: string;
  /** The files under `<name>/`, by path relative to it, with their SHA-256. */
  files: { path: string; sha256: string }[];
}

/** The manifest in `text`, or undefined when it is not one this tolva reads. */
export function parseManifest(text: string | undefined): BundleManifest | undefined {
  if (text === undefined) return undefined;
  const parsed = safeJson(text) as Partial<BundleManifest> | undefined;
  if (parsed?.version !== bundleVersion) return undefined;
  const valid = [parsed.commit, parsed.tree].every((value) => typeof value === 'string');
  return valid && Array.isArray(parsed.producers) && Array.isArray(parsed.artifacts)
    ? (parsed as BundleManifest)
    : undefined;
}

/**
 * Whether a bundle measured `at`: a tool that reads history needs the same commit, any other the
 * same tree; a dirty bundle's tree is the working tree's, which no commit names.
 */
export function bundleMeasured(
  manifest: Pick<BundleManifest, 'commit' | 'tree'>,
  at: { commit: string; tree: string },
  readsHistory: boolean,
): boolean {
  return readsHistory ? manifest.commit === at.commit : manifest.tree === at.tree;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
