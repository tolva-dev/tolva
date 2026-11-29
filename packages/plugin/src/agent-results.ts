/** The typed `result` of a report, by kind. Each has its own version, the title of its schema. */
export interface AgentResults {
  review: ReviewResult;
  'dependency-review': DependencyReviewResult;
  refute: RefuteResult;
  'draft-model': DraftModelResult;
  'fix-signals': FixSignalsResult;
  'repair-tests': RepairTestsResult;
  'resolve-conflicts': ResolveConflictsResult;
}

export type Level = 'low' | 'medium' | 'high';

export interface ReviewResult {
  risk?: { level: Level; riskiest: { path: string; why: string }[] } | undefined;
  findings: ReviewFinding[];
}

export interface ReviewFinding {
  path: string;
  line?: number | undefined;
  severity: Level;
  title: string;
  reasoning: string;
  reproduction?: string | undefined;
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
    qualities: Record<string, 'critical' | 'high' | 'normal' | 'low'>;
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
