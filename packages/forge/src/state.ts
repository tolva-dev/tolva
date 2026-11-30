/** Whether a pull request can merge into its base, normalized from what the forge reports. */
export type Mergeability = 'clean' | 'behind' | 'conflict' | 'blocked' | 'unknown';

/** The state of a gate: one commit status or check run on a head. */
export type GateState = 'success' | 'failure' | 'pending' | 'neutral' | 'skipped';

export interface Gate {
  name: string;
  conclusion: GateState;
  url?: string;
  /** The check run's output title, such as why a reviewer skipped the head. */
  title?: string;
  /** A commit status's description, such as "tolva: needs a decision". */
  description?: string;
}

/** What a gate says about itself: a status's description, else a check run's title. */
export function gateNote(gate: Gate): string | undefined {
  return gate.description ?? gate.title;
}

/** How much a finding weighs, for an annotation on a check run. */
export type AnnotationSeverity = 'low' | 'medium' | 'high';

/** A note on one line of a file, shown with a check run. */
export interface CheckAnnotation {
  path: string;
  line: number;
  severity: AnnotationSeverity;
  title?: string;
  message: string;
}

/** A check run to post on a head; a `pending` conclusion keeps it in progress. */
export interface CheckRunInput {
  sha: string;
  name: string;
  conclusion: GateState;
  title: string;
  summary: string;
  annotations: CheckAnnotation[];
}
