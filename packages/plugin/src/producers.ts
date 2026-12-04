import type { FileSystem, RepoFacts } from './contract.ts';
import type { CoverageCommand, Ecosystem } from './ecosystem.ts';
import type { ToolRequirement, ToolSource } from './tools.ts';

/**
 * Where a producer runs: `repository` in the project's own environment (its CI job or a local
 * checkout with the project's toolchain), `tolva` inside tolva through its tool runner.
 */
export type ProducerSide = 'repository' | 'tolva';

/**
 * One measurement and the standard artifact it outputs. `tolva measure` runs the tolva-side
 * producers and collects the repository-side ones' reports into a measurement bundle.
 */
export interface Producer {
  id: string;
  summary: string;
  side: ProducerSide;
  artifact: ProducedArtifact;
  /** Repository side: the reports its steps leave in the checkout, relative to the root. */
  reports?(input: ProducerInput): Promise<string[]>;
  /** Repository side: CI steps that write the reports, as YAML lines of the detected CI. */
  steps?(input: ProducerInput, pin: (action: string) => string): Promise<string[]>;
  /** Repository side: commands that write the report locally, for the daemon and the owner. */
  local?(input: ProducerInput): Promise<LocalProduction | undefined>;
  /** Tolva side: the tools it runs, which give its version and why it cannot run here. */
  tools?: ToolRequirement[];
  /**
   * Tolva side: runs through the tool runner and returns its artifact's files by path. Without it
   * the producer's tools run as the check modules call them, in the same measuring pass.
   */
  run?(context: ProducerContext): Promise<ReadonlyMap<string, string>>;
}

/** The artifact name (`tolva-coverage`, `tolva-tools`, …) and the format of its files. */
export interface ProducedArtifact {
  name: string;
  format: string;
}

/** The repository a producer measures, at one tree. */
export interface ProducerInput {
  fs: FileSystem;
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
}

export interface ProducerContext extends ProducerInput {
  tools: ToolSource;
}

/** Commands that write a report into a directory outside the repository, as an ecosystem runs its tests. */
export type LocalProduction = Pick<CoverageCommand, 'id' | 'commands' | 'files' | 'reports'>;

/** The version a producer reports: its tools' versions, none for a repository-side producer. */
export function producerVersion(producer: Producer): string | undefined {
  const versions = [...new Set((producer.tools ?? []).map((tool) => tool.version))];
  return versions.length > 0 ? versions.join(', ') : undefined;
}
