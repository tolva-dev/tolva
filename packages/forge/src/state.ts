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
