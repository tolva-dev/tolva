import type {
  AgentRunner,
  CiProvider,
  ExternalReviewer,
  ForgeProvider,
  ReportFormat,
  UpdateBot,
} from './providers.ts';
import type { Ecosystem } from './ecosystem.ts';
import type { Notifier } from './notifiers.ts';
import type { IgnoreFile } from './ignore-files.ts';
import type { ReportSource } from './reports.ts';
import type { ReleaseRegistry } from './release-registries.ts';
import type { ToolRequirement, ToolSource } from './tools.ts';
import type { Topic } from './topics.ts';
import type { Asker } from './asks.ts';
import type { Recipe, TaskKind, WorkType } from './recipes.ts';
import type { Producer } from './producers.ts';

/** The quality aspects every indicator belongs to (ISO/IEC 25010). */
export const aspects = [
  'functional-suitability',
  'reliability',
  'security',
  'maintainability',
  'performance-efficiency',
  'compatibility',
  'usability',
  'portability',
] as const;

export type Aspect = (typeof aspects)[number];
export type Severity = 'low' | 'medium' | 'high';
export type Fixable = 'deterministic' | 'agent' | 'none';
export type Direction = 'up' | 'down';

export interface Location {
  path: string;
  startLine?: number | undefined;
  endLine?: number | undefined;
}

/** One finding of a rule, stable across commits through its fingerprint. */
export interface Signal {
  rule: string;
  module: string;
  severity: Severity;
  target: { kind: string; id: string };
  location: Location | null;
  message: string;
  value: Record<string, unknown>;
  fingerprint: string;
  fixable: Fixable;
}

export interface RepoFacts {
  languages: string[];
  packageManagers: string[];
  testRunners: string[];
  ci: string[];
}

/** The repository at one commit: paths are relative to its root, globs follow node:path matchesGlob. */
export interface FileSystem {
  read(path: string): Promise<string | undefined>;
  /** The file's bytes as stored, for content that may not be text; absent where only text is read. */
  readBytes?(path: string): Promise<Uint8Array | undefined>;
  glob(pattern: string): Promise<string[]>;
  /** When each line of a file was last changed; absent without version control, undefined for a file without history. */
  blame?(path: string): Promise<BlameLine[] | undefined>;
}

/** One line of a file and when it was last changed, in seconds since the epoch; author-agnostic. */
export interface BlameLine {
  line: number;
  time: number;
}

export type ArtifactFiles = ReadonlyMap<string, string>;

/** CI contract artifacts (tolva-coverage, tolva-tests, tolva-findings, tolva-sbom) by name. */
export interface ArtifactSource {
  get(name: string): Promise<ArtifactFiles | undefined>;
}

export interface HistoryEntry {
  commit: string;
  recordedAt: string;
  values: Record<string, number>;
  /** Each package's values by package name, in a repository with packages. */
  packages?: Record<string, Record<string, number>>;
  failedTests?: string[];
}

export interface Module {
  id: string;
  summary: string;
  /** Whether it runs here; `ecosystems` are the registered ones, for modules that read their parts. */
  appliesTo(facts: RepoFacts, ecosystems?: readonly Ecosystem[]): boolean;
  /** CI artifacts that must be present and tools that must run here, or the module is skipped. */
  requires?: ModuleRequirements;
  providers: Provider[];
  rules: Rule[];
  /** Files its tools read ignores from, so Verify flags a change that adds or widens one. */
  ignoreFiles?: IgnoreFile[];
}

export interface ModuleRequirements {
  artifacts?: string[];
  tools?: ToolRequirement[];
  /**
   * A key of the module's config section that must be `true`: for a module or provider whose tool
   * runs code from the repository, such as configuration files it loads, which the repository opts
   * into.
   */
  optIn?: string;
  /**
   * Reads package registries' release metadata (`tools.releases`): unmet where the runner has
   * none, as when the owner turned registry lookups off.
   */
  registries?: boolean;
}

export interface Provider<Output = unknown> {
  id: string;
  /**
   * Whether it runs here, for a module with one provider per ecosystem; always when omitted. A
   * provider that does not apply is left out without a reason.
   */
  appliesTo?(facts: RepoFacts, ecosystems?: readonly Ecosystem[]): boolean;
  /**
   * What this provider alone needs. When unmet it does not run, the module runs its other providers
   * and the rules that use one of them, and reports the provider skipped with the reason; the module
   * is skipped only when none of its applicable providers can run.
   */
  requires?: ModuleRequirements;
  /**
   * The id of another provider of the module this one stands in for: it runs only when that one
   * cannot run here, such as an external tool behind tolva's own engine.
   */
  fallbackFor?: string;
  run(context: ProviderContext): Promise<Output>;
}

export interface ProviderContext {
  fs: FileSystem;
  facts: RepoFacts;
  /** Every registered ecosystem, in load order. */
  ecosystems: readonly Ecosystem[];
  /** Every registered update bot, in load order. */
  bots: readonly UpdateBot[];
  artifacts: ArtifactSource;
  /** The CI contract artifacts parsed by the registered report formats. */
  reports: ReportSource;
  /** Runs the tools the modules declare in `requires.tools`, at this commit. */
  tools: ToolSource;
  /** Recorded history of the default branch, oldest first. */
  records: readonly HistoryEntry[];
  /** The section of `modules:` in .tolva/config.yml of the module this provider runs for. */
  config: unknown;
}

export interface Rule {
  id: string;
  summary: string;
  aspect: Aspect;
  severity: Severity;
  uses: string[];
  detect(input: RuleInput): Signal[];
  /** Rules with a metric return signals most valuable first; others are sorted by location. */
  metric?: Metric;
  /** Module options whose limits decide what this rule counts, such as a complexity budget. */
  thresholds?: Threshold[];
  /** Narrow instructions an agent follows to repair signals marked `fixable: agent`. */
  brief?: string;
  /** Deterministic repair of one signal: files to write and commands to run, or none when it cannot be fixed. */
  fix?(signal: Signal, context: FixContext): Promise<FixStep[]>;
  /** How Improve groups and checks an agent's fix of this rule beyond re-running it. */
  agentFix?: AgentFixPolicy;
}

/**
 * Agent-fix settings for one rule. A rule whose module reads a CI artifact is agent-fixed only with
 * `remeasure`, since its signals cannot be re-detected from the worktree alone.
 */
export interface AgentFixPolicy {
  /** `tests`: the fix may change test files only, and any other change rejects it. */
  changes?: 'tests';
  /** Signals one pull request takes, most valuable first; five when omitted. */
  batch?: number;
  /**
   * The CI artifact the signals come from, re-measured in the fix worktree by an ecosystem command;
   * without one, a `changes: 'tests'` fix stands on passing tests and is marked as not re-measured.
   */
  remeasure?: string;
  /** Whether a signal still present after the fix counts as resolved because its value improved. */
  improved?(before: Signal, after: Signal): boolean;
}

export type FixStep = FileEdit | FixCommand;

export interface FileEdit {
  path: string;
  content: string;
}

/**
 * An ecosystem command a fix runs at the repository root after the file edits: an executable on
 * the path and its arguments, no shell, with a timeout and without forge credentials.
 */
export interface FixCommand {
  command: string;
  args: string[];
}

export interface FixContext {
  fs: FileSystem;
  facts: RepoFacts;
  /** Every registered update bot, in load order; none when omitted. */
  bots?: readonly UpdateBot[];
  /** Every registered ecosystem, in load order; none when omitted. */
  ecosystems?: readonly Ecosystem[];
  /** Resolves a ref of a repository on the forge, such as a tag, to its commit SHA, when the forge is reachable. */
  resolveRef?(slug: string, ref: string): Promise<string | undefined>;
}

/** What a metric's value is, beyond its unit; only `size` is known. */
export type MetricKind = 'size';

export interface Metric {
  direction: Direction;
  unit: string;
  value(input: RuleInput): number | undefined;
  target?: number;
  /**
   * A raw value, such as lines of code, recorded and charted but never judged: it has no tolerance,
   * so it is never near or in breach, whatever the aspect's weight.
   */
  informational?: boolean;
  /**
   * `size` for a value that grows with the code base itself, such as lines of code or a complexity
   * total: the trade-off of work that adds capability scores it against the change's growth.
   */
  kind?: MetricKind;
  /**
   * The value's breakdown by part, such as each function's complexity keyed `path#name`, for finer
   * deltas between two revisions; never judged.
   */
  parts?(input: RuleInput): Record<string, number> | undefined;
  /**
   * The value over the files `inside` accepts, such as one package's, for per-package indicators;
   * a metric without it is measured for the whole repository only.
   */
  within?(input: RuleInput, inside: (path: string) => boolean): number | undefined;
  /**
   * One indicator per item instead of the rule's own, such as one per benchmark of a CI artifact:
   * each is `<rule id>:<key>` in the rule's aspect, with its own unit and direction where it gives
   * them, and `informational` applies to every one. `value` is then not reported.
   */
  series?(input: RuleInput): MetricPoint[];
}

/** One indicator of a rule's series. */
export interface MetricPoint {
  key: string;
  value: number;
  unit?: string;
  direction?: Direction;
  summary?: string;
}

/** A numeric option in the rule's module section of `modules:` in .tolva/config.yml. */
export interface Threshold {
  key: string;
  default: number;
}

export interface RuleInput {
  outputs: ReadonlyMap<string, unknown>;
  facts: RepoFacts;
  /** Every registered ecosystem, in load order. */
  ecosystems: readonly Ecosystem[];
  /** This module's section of `modules:` in .tolva/config.yml. */
  config: unknown;
}

/** A package tolva loads from `plugins:` in its configuration; tolva's own parts are plugins too. */
export interface Plugin {
  name: string;
  modules?: Module[];
  forges?: ForgeProvider[];
  ci?: CiProvider[];
  agents?: AgentRunner[];
  reviewers?: ExternalReviewer[];
  bots?: UpdateBot[];
  ecosystems?: Ecosystem[];
  reports?: ReportFormat[];
  /** Channels that tell the owner about decisions; configured in the owner config only. */
  notifiers?: Notifier[];
  /** Run log kinds the plugin records, each with the schema its payload must match. */
  events?: EventKindSpec[];
  /** Decision topics the plugin asks: `id` is `<plugin>:<topic>`, so it never shadows tolva's own. */
  topics?: Topic[];
  /** Ask decisions of the plugin's own topics, or of built-in ones. */
  asks?: Asker[];
  /** Where tools publish new versions, so tool pins can be kept current. */
  releaseRegistries?: ReleaseRegistry[];
  /** Kinds of work; each is done by the one recipe that names it. */
  workTypes?: WorkType[];
  /** Kinds of agent task the recipes' agent steps name. */
  taskKinds?: TaskKind[];
  /** Ordered steps, agent tasks and deterministic gates, that do work types. */
  recipes?: Recipe[];
  /** Measurements and the artifacts they output, for `tolva measure` and the CI templates. */
  producers?: Producer[];
}

/**
 * A run log kind a plugin adds: `id` is `<plugin>:<kind>`, `payload` any schema with `parse` (a zod
 * schema works), which throws on a payload that does not match; `version` is the payload's `v`.
 */
export interface EventKindSpec {
  id: `${string}:${string}`;
  version?: number;
  payload: { parse(value: unknown): unknown };
}

export type PluginCategory = Exclude<keyof Plugin, 'name'>;

/** Every category a plugin can contribute to, in the order tolva reads them. */
export const pluginCategories = [
  'modules',
  'forges',
  'ci',
  'agents',
  'reviewers',
  'bots',
  'ecosystems',
  'reports',
  'notifiers',
  'events',
  'topics',
  'asks',
  'releaseRegistries',
  'workTypes',
  'taskKinds',
  'recipes',
  'producers',
] as const satisfies readonly PluginCategory[];
