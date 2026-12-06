import type { FileSystem, FixCommand, RepoFacts } from './contract.ts';
import type { DependencyUpdateReader } from './dependency-updates.ts';
import type {
  CommentMarkers,
  ManifestEdit,
  ModuleRules,
  TypeEscapeSpec,
} from './ecosystem-checks.ts';
import type { ReleaseHistorySource } from './package-releases.ts';
import type { CiRuntime, LicenseListing } from './providers.ts';
import type { ReleaseSupport } from './release.ts';
import type { RuntimeHinter } from './runtime-hints.ts';
import type { WorkspacePackage } from './workspace.ts';

/** Everything one language brings; each part is optional and tolva reads the parts of all of them. */
export interface Ecosystem {
  id: string;
  /** Files whose presence sets a repository fact. */
  markers?: Marker[];
  runtimes?: RuntimeSpec[];
  /** Globs of configuration files that pin runtimes in setup steps or image tags, as workflows. */
  runtimeConfigs?: string[];
  lockfiles?: LockfileSpec[];
  /** Registries that date the packages of its lockfiles, for `deps/libyear`. */
  releaseHistories?: ReleaseHistorySource[];
  linters?: LinterSpec[];
  /** Package manager or CI fact → the ecosystem name dependency update tools use. */
  updateEcosystems?: Record<string, string>;
  ciRecipes?: CiRecipe[];
  /** Test file paths this language names beyond the language-neutral ones (`tests/`, `.test.`). */
  testFiles?: RegExp[];
  /** Readers of this language's dependency updates in a diff, for the dependency review. */
  dependencyUpdates?: DependencyUpdateReader[];
  /** How its manifests drop a dependency, before `commands` sync the lockfile. */
  manifestEdits?: ManifestEdit[];
  /** Package manager commands deterministic fixes run in the fix worktree. */
  commands?: PackageManagerCommands[];
  /** Commands that run the tests with line coverage, so Improve can re-measure an agent's tests. */
  coverage?: CoverageCommand[];
  /** Extensions of source files people write in this language, without the dot, as `py`. */
  sourceExtensions?: string[];
  /** Name endings of files this language's tools generate beside its sources, as `.d.ts`. */
  generatedSuffixes?: string[];
  /** Type checker escapes the `types` module counts. */
  typeEscapes?: TypeEscapeSpec[];
  /** How comments start in its files, for the notes the `notes` module reads. */
  commentMarkers?: CommentMarkers[];
  /** Rules this language adds to a check module, under the module's id. */
  moduleRules?: ModuleRules[];
  /** Install, start, and entry point commands its files declare, suggested by `repo:init`. */
  runtimeHints?: RuntimeHinter[];
  /** How a release candidate writes its version and how its built package is smoke tested. */
  release?: ReleaseSupport;
  /**
   * The entry points of the public API at a tree: files whose exports, and the exports of what
   * they re-export, are public (a package's entry file, a crate's `lib.rs`), or directories ending
   * in `/` all of whose files are.
   */
  apiEntries?(fs: FileSystem): Promise<string[]>;
  /** The packages its workspace manifest declares below the root, as a pnpm or Cargo workspace. */
  workspacePackages?(fs: FileSystem): Promise<WorkspacePackage[]>;
}

/** Runs the tests with line coverage in a worktree; skipped when its first executable is missing. */
export interface CoverageCommand {
  id: string;
  applies(facts: RepoFacts, fs: FileSystem): Promise<boolean>;
  /**
   * Run in order at the root, no shell, without forge credentials; the last runs the tests and
   * writes a coverage report a registered format reads (lcov, Cobertura, ...) into `directory`, an
   * absolute path outside the repository that exists before the commands run.
   */
  commands(directory: string, facts: RepoFacts): FixCommand[];
  /** Files written into `directory` before the commands run, by name (a Gradle init script). */
  files?(directory: string): Record<string, string>;
  /** Globs of reports the tool can only write inside the repository; read after the commands. */
  reports?: string[];
}

/** One package manager's repair commands; fixes that need them are skipped when `tool` is missing. */
export interface PackageManagerCommands {
  /** The package manager fact. */
  packageManager: string;
  /** The executable the commands run. */
  tool: string;
  /** Merges one package's versions locked within one compatible range. */
  dedupe?(duplicate: { name: string; versions: string[] }): FixCommand[];
  /** Brings the lockfile in line with edited manifests, without installing or running scripts. */
  syncLockfile?(): FixCommand[];
  /** Moves a locked package to at least `to` within the declared ranges, in the lockfile only. */
  update?(update: PackageUpdate): FixCommand[];
}

/** One locked package to move from `from` to `to`; `directory` holds its lockfile, `''` the root. */
export interface PackageUpdate {
  name: string;
  from: string;
  to: string;
  directory: string;
}

/**
 * A path from the root (`file`) or a glob (`glob`) that, when present, adds `value` to `fact`.
 * With `firstLine`, a file counts only when its first line matches, such as a shebang; a glob
 * then reads a bounded number of its files.
 */
export type Marker = ({ file: string } | { glob: string }) & {
  fact: keyof RepoFacts;
  value: string;
  firstLine?: RegExp;
};

/** One language runtime: where repositories pin it, how to read a release line, and when lines end. */
export interface RuntimeSpec {
  id: string;
  /** Files that hold only a version, or a reader that finds it in the file. */
  files: { path: string; read?: (text: string) => string | undefined }[];
  /** The setup action input, as in `node-version:`. */
  setupKey: string;
  /** Container images by name; the tag carries the version. */
  images: string[];
  /** Names in .tool-versions. */
  tools: string[];
  lineOf(version: string): string | undefined;
  /** End-of-life dates by release line; lines missing here are not judged. */
  endOfLife: Record<string, string>;
}

export interface Locked {
  name: string;
  version: string;
  /**
   * The environments this version is locked for, when the lockfile locks the package at several
   * versions split by environment (Python markers, NuGet target frameworks, Gradle and sbt
   * configurations); versions for different environments never install together, so they are
   * not duplicates.
   */
  environment?: string;
}

/** A lockfile by name; tolva reads the packages of those with a parser. */
export interface LockfileSpec {
  path: string;
  /** The package manager fact that writes it. */
  packageManager: string;
  parse?(text: string): Locked[];
  /**
   * Which packages the repository declares; absent when tolva cannot tell. Reads the lockfile and,
   * when it does not record the manifests (yarn v1, Poetry), the manifests beside it.
   */
  declared?(text: string, fs: FileSystem): DeclaredPackages | Promise<DeclaredPackages>;
  /**
   * Paths where the manifests call for this lockfile, as `go.sum` beside a go.mod that requires
   * modules; `lockfile/missing` reports those absent. Read from the manifests alone, statically.
   */
  expected?(fs: FileSystem): Promise<string[]>;
  /**
   * Dependencies the manifests declare that the lockfile at `path` does not lock, so it is out of
   * date (`lockfile/out-of-date`), by name.
   */
  unlocked?(text: string, fs: FileSystem): string[] | Promise<string[]>;
}

/** What a lockfile records of the repository's own manifests. */
export interface DeclaredPackages {
  /** Packages its manifests declare, at their locked versions, without its own packages. */
  direct: Locked[];
  /** Names of its own workspace packages, which the lockfile may list among its packages. */
  workspace: string[];
}

export interface LinterSpec {
  /** The language fact it lints. */
  language: string;
  /** Other language facts the same linters cover, as `typescript` for `javascript`. */
  covers?: string[];
  /** File name globs of its configuration files anywhere in the repository. */
  configs: string[];
  /** Whether the settings live inside another file instead, as `[tool.ruff]` in pyproject.toml. */
  inline?(fs: FileSystem): Promise<boolean>;
}

/** CI steps that test one ecosystem and write the reports tolva reads; steps are YAML lines. */
export interface CiRecipe {
  id: string;
  applies(facts: RepoFacts, fs: FileSystem): Promise<boolean>;
  /** Actions the steps use, pinned when the workflow is written. */
  actions: string[];
  steps(fs: FileSystem, facts: RepoFacts, pin: (action: string) => string): Promise<string[]>;
  /** Report paths the steps write; a recipe may produce only some. */
  reports(fs: FileSystem): Promise<{ lcov?: string; junit?: string }>;
  /** Steps for an SBOM with licenses when the language-neutral SBOM step lacks them. */
  licenses?(facts: RepoFacts): LicenseListing | undefined;
  /** The runtime whose image runs the steps' commands, for a CI that has no setup actions. */
  runtime?(facts: RepoFacts): CiRuntime | undefined;
}
