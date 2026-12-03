import type { FileSystem, FixCommand, RepoFacts } from './contract.ts';

/** What one ecosystem brings to a release: the version in its manifests and a smoke of its package. */
export interface ReleaseSupport {
  /** Manifests at the repository root that carry the version, and how to write the next one. */
  bump?: VersionBump[];
  /** Packs the package, installs it into a clean directory, and loads it. */
  pack?: PackSmoke[];
}

/** One manifest's version, read and written as text so the rest of the file stays as it is. */
export interface VersionBump {
  /** The manifest's path from the root, as `package.json`. */
  file: string;
  /** The version the manifest declares; undefined when it declares none of its own. */
  version(text: string): string | undefined;
  /** The text with `version` in place of the declared one; undefined when it declares none. */
  bump(text: string, version: string): string | undefined;
}

/**
 * A pack → install → load smoke of the package a release would publish. The steps run in order,
 * with no shell and no forge credentials: `root` at the candidate head, `scratch` in an empty
 * directory outside the repository that `directory` names. Skipped when the first tool is missing.
 */
export interface PackSmoke {
  id: string;
  applies(facts: RepoFacts, fs: FileSystem): Promise<boolean>;
  steps(directory: string, fs: FileSystem, facts: RepoFacts): Promise<PackStep[]>;
}

export interface PackStep extends FixCommand {
  cwd: 'root' | 'scratch';
}
