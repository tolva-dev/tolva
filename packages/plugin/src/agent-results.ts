import type { Aspect } from './contract.ts';

/** The typed `result` of a report, by kind. Each has its own version, the title of its schema. */
export interface AgentResults {
  review: ReviewResult;
  'dependency-review': DependencyReviewResult;
  refute: RefuteResult;
  'draft-model': DraftModelResult;
  'fix-signals': FixSignalsResult;
  'repair-tests': RepairTestsResult;
  'resolve-conflicts': ResolveConflictsResult;
  rank: RankResult;
  'triage-idea': TriageIdeaResult;
}

export type Level = 'low' | 'medium' | 'high';

/** Nullable rather than optional throughout, as strict structured output requires every field. */
export interface ReviewResult {
  risk: { level: Level; riskiest: { path: string; why: string }[] } | null;
  findings: ReviewFinding[];
}

export interface ReviewFinding {
  path: string;
  line: number | null;
  severity: Level;
  title: string;
  reasoning: string;
  reproduction: string | null;
  /** The exact replacement for `line`, posted as a suggestion. */
  suggestion: string | null;
}

export interface DependencyReviewResult extends ReviewResult {
  /** What changed upstream and whether it touches this repository's usage of it. */
  upstream: { changes: string; touchesUsage: boolean };
}

export interface RefuteResult {
  verdict: 'confirmed' | 'refuted';
  reason: string;
}

export interface DraftModelResult {
  purpose: {
    summary: string;
    users: string;
    /** A weight for every quality aspect. */
    qualities: Record<Aspect, 'critical' | 'high' | 'normal' | 'low'>;
    nonGoals: string;
  };
  features: { id: string; title: string; description: string; claims: string[] }[];
}

/** Signal fingerprints the model believes it fixed or left. */
export interface FixSignalsResult {
  resolved: string[];
  remaining: string[];
}

export interface RepairTestsResult {
  cause: string;
}

export interface ResolveConflictsResult {
  files: { path: string; kept: 'ours' | 'theirs' | 'both' | 'rewritten'; why: string }[];
}

/** A reordering of the candidates code listed: every input id exactly once, with why. */
export interface RankResult {
  order: string[];
  reasons: { id: string; reason: string }[];
}

export type TriageClass = 'in-scope' | 'non-goal' | 'duplicate' | 'bug';

/** Where an idea stands against the purpose; `duplicateOf` and `reproduction` only for their class. */
export interface TriageIdeaResult {
  classification: TriageClass;
  duplicateOf: number | null;
  reproduction: string | null;
  rationale: string;
}
