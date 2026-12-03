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
  'build-round': BuildRoundResult;
  'draft-claim-cases': DraftClaimCasesResult;
  'investigate-setup': InvestigateSetupResult;
  'judge-case': JudgeCaseResult;
  'plan-spec': PlanSpecResult;
  'implement-plan': ImplementPlanResult;
  'reproduce-bug': ReproduceBugResult;
  'classify-work': ClassifyWorkResult;
  'judge-tradeoff': JudgeTradeoffResult;
  'draft-release-notes': DraftReleaseNotesResult;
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
  /** Architecture notes and conventions for agents, recorded in `.tolva/knowledge.md`. */
  knowledge: { architecture: string; conventions: string[] } | null;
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

/** One Build discussion round: what it found, what it asks, and the spec as it stands. */
export interface BuildRoundResult {
  summary: string;
  /** The smallest set of questions that blocks progress, each with the options it offers. */
  questions: { id: string; text: string; options: string[] }[];
  /** The current spec draft, or null while there is not enough agreed to draft one. */
  specDraft: SpecDraft | null;
  /** Decisions the owner made in this round's input, one line each, for the running summary. */
  decisionsRecorded: string[];
}

export interface SpecDraft {
  goal: string;
  scope: string;
  nonGoals: string;
  /** Claims the spec adds, each on the feature (an id) it belongs to. */
  acceptanceClaims: { feature: string; claim: string }[];
}

/** Executable cases for claims that have none; code keeps only those that name a claim exactly. */
export interface DraftClaimCasesResult {
  cases: DraftedClaimCase[];
  /** Claims for behavior no claim states, each with its case: for a `goal` feature or a new one. */
  proposed: ProposedClaimCase[];
}

export interface ProposedClaimCase extends DraftedClaimCase {
  /** The title of a new feature; null for an existing one. */
  title: string | null;
}

export interface DraftedClaimCase {
  feature: string;
  claim: string;
  /** One plain shell line run at the repository root. */
  run: string;
  exit: number | null;
  stdout: string | null;
  stderr: string | null;
}

/** How to set the app up and exercise it, for what the repository's files do not declare. */
export interface InvestigateSetupResult {
  /** One plain shell line installing dependencies, or null when there is nothing to install. */
  setup: string | null;
  smoke: InvestigatedSmokeCheck[];
}

export interface InvestigatedSmokeCheck {
  name: string;
  /** One plain shell line run at the repository root. */
  run: string;
  /** Text stdout must contain, or null when the exit code alone tells. */
  stdout: string | null;
}

/** Whether a claim case's recorded output meets the expectation no exact text could state. */
export interface JudgeCaseResult {
  verdict: 'pass' | 'fail';
  /** One line for people: what in the output meets or misses the expectation. */
  reason: string;
  /** The exact text of stdout or stderr the verdict rests on, or null when an absence is the point. */
  evidence: string | null;
}

/** An approved spec split into planned pull requests, each one issue; `dependsOn` names keys. */
export interface PlanSpecResult {
  items: PlannedItem[];
}

export interface PlannedItem {
  /** A short kebab-case key, unique in the plan; the planned issue's fingerprint ends with it. */
  key: string;
  title: string;
  body: string;
  /** The spec's acceptance claims this pull request makes pass. */
  featureClaims: { feature: string; claim: string }[];
  /** Keys of earlier items this one builds on. */
  dependsOn: string[];
  /** The registered work type of the item, such as `feature-slice` or `refactor`. */
  workType: string;
  /** The most lines the pull request should add and remove together. */
  diffBudget: number;
}

/** One planned issue implemented; each claim with the test or behavior that shows it passes. */
export interface ImplementPlanResult {
  claims: { feature: string; claim: string; evidence: string }[];
}

/** The tests the model wrote to show the bug, and what it believes causes it. */
export interface ReproduceBugResult {
  tests: { path: string; name: string }[];
  cause: string;
}

/** The work type the model picked among the candidates it was given, and why. */
export interface ClassifyWorkResult {
  workType: string;
  reason: string;
}

/** Whether the stated intent justifies a neutral trade-off; evidence for the owner, never a number. */
export interface JudgeTradeoffResult {
  justified: 'yes' | 'no' | 'unclear';
  reason: string;
}

/**
 * The prose of a release's notes, one line per pull request code collected; code keeps a line only
 * when it names one of them, and links it.
 */
export interface DraftReleaseNotesResult {
  summary: string;
  lines: { pull: number; text: string }[];
}
