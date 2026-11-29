import type { ArtifactSource } from './artifacts.ts';
import type { Aspect } from './aspect.ts';
import type { RepoFacts } from './facts.ts';
import type { FileSystem } from './filesystem.ts';
import type { HistoryEntry } from './history.ts';
import type { Direction } from './indicator.ts';
import type { Signal } from './signal.ts';

export interface Module {
  id: string;
  summary: string;
  appliesTo(facts: RepoFacts): boolean;
  requires?: { artifacts?: string[] };
  providers: Provider[];
  rules: Rule[];
}

export interface Provider<Output = unknown> {
  id: string;
  run(context: ProviderContext): Promise<Output>;
}

export interface ProviderContext {
  fs: FileSystem;
  facts: RepoFacts;
  artifacts: ArtifactSource;
  /** Recorded history of the default branch, oldest first. */
  records: readonly HistoryEntry[];
}

export interface Rule {
  id: string;
  summary: string;
  aspect: Aspect;
  severity: Signal['severity'];
  uses: string[];
  detect(input: RuleInput): Signal[];
  /** Rules with a metric return signals most valuable first; others are sorted by location. */
  metric?: Metric;
  /** Narrow instructions an agent follows to repair signals marked `fixable: agent`. */
  brief?: string;
  /** Deterministic repair of one signal: the files to write, or none when it cannot be fixed. */
  fix?(signal: Signal, context: FixContext): Promise<FileEdit[]>;
}

export interface FileEdit {
  path: string;
  content: string;
}

export interface FixContext {
  fs: FileSystem;
  facts: RepoFacts;
  /** Resolves a GitHub Action reference such as a tag to its commit SHA, when tolva can reach GitHub. */
  resolveActionRef?(action: string, ref: string): Promise<string | undefined>;
}

export interface Metric {
  direction: Direction;
  unit: string;
  value(input: RuleInput): number | undefined;
  target?: number;
}

export interface RuleInput {
  outputs: ReadonlyMap<string, unknown>;
  facts: RepoFacts;
  config: unknown;
}

export function outputOf<Output>(input: RuleInput, provider: Provider<Output>): Output {
  if (!input.outputs.has(provider.id)) throw new Error(`provider ${provider.id} has not run`);
  return input.outputs.get(provider.id) as Output;
}
