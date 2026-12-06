import {
  reportArtifacts,
  type AgentFixPolicy,
  type ArtifactSource,
  type Module,
  type Rule,
} from '@tolva/core';
import type { Config } from '../../../runtime/config/config.ts';

export interface AgentRules {
  briefs: Map<string, string>;
  policies: Map<string, AgentFixPolicy>;
  /** The CI artifacts whose rules Improve can re-measure, so the only ones it reads. */
  artifacts: Set<string>;
}

/** Whether Improve can re-measure a CI artifact locally. */
export type Remeasurable = (artifact: string) => boolean;

/**
 * The rules an agent may fix: those with a brief, except rules reading a CI artifact that have no
 * way to re-measure it, since re-running them on the worktree alone would find nothing.
 */
export function agentRulesOf(
  modules: readonly Module[],
  remeasurable: Remeasurable = () => true,
): AgentRules {
  const fixable = modules.flatMap((module) =>
    module.rules.filter((rule) => rule.brief && checkable(module, rule, remeasurable)),
  );
  return {
    briefs: new Map(fixable.map((rule) => [rule.id, rule.brief ?? ''])),
    policies: new Map(fixable.flatMap((rule) => (rule.agentFix ? [[rule.id, rule.agentFix]] : []))),
    artifacts: new Set(fixable.flatMap((rule) => rule.agentFix?.remeasure ?? [])),
  };
}

/** The artifacts as the forge has them, limited to the ones Improve may use. */
export function onlyArtifacts(source: ArtifactSource, names: ReadonlySet<string>): ArtifactSource {
  return { get: async (name) => (names.has(name) ? source.get(name) : undefined) };
}

/** The benchmarks are re-measured only with the base branch's bench command (`revise.bench`). */
export function remeasurableIn(config: Config): Remeasurable {
  return (artifact) => artifact !== reportArtifacts.bench || Boolean(config.repo?.revise?.bench);
}

function checkable(module: Module, rule: Rule, remeasurable: Remeasurable): boolean {
  const artifacts = module.requires?.artifacts ?? [];
  return artifacts.every((name) => rule.agentFix?.remeasure === name && remeasurable(name));
}
