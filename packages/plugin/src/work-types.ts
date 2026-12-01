/** A kind of work, such as a bug fix or a feature slice; exactly one recipe names it. */
export interface WorkType {
  id: string;
  summary: string;
  /** The work-type layer of the system prompt of every task of this type. */
  guidance?: string;
  /** Deterministic rules that classify work as this type; the highest priority match wins. */
  rules?: readonly ClassificationRule[];
}

/** One deterministic reason a work is of a type, read from the work's facts only. */
export interface ClassificationRule {
  /** Unique among the rules of all work types; recorded with the classification. */
  id: string;
  summary: string;
  /** A match of a higher priority wins over a lower one; 0 when omitted. */
  priority?: number;
  matches(work: WorkProfile): boolean;
}

/** What tolva knows about a work before any model reads it. */
export interface WorkProfile {
  /** Where the work comes from: `build`, `improve`, `revise`, `dependency`, or `human`. */
  origin: string;
  /** The rule whose findings an Improve work fixes. */
  rule?: string | undefined;
  /** The dependency a dependency update moves, and how far. */
  dependency?: { name: string; jump: DependencyJump } | undefined;
  /** The labels on the work's issue or pull request. */
  labels: readonly string[];
  /** The files the work changes, or names when it has not changed any yet. */
  files: readonly { path: string; kind: FileKind }[];
  /** The work's free text, such as a planned issue's title and body. */
  text?: { title: string; body: string } | undefined;
}

export type DependencyJump = 'major' | 'minor' | 'patch' | 'other';
export type FileKind = 'test' | 'docs' | 'code';
