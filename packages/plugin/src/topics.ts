/** What a decision is about: a pull request, an issue, a spec, an indicator, or the repository. */
export interface DecisionSubject {
  kind: 'pull' | 'issue' | 'spec' | 'repository' | 'indicator';
  number?: number;
  /** The indicator id, for subjects named rather than numbered. */
  id?: string;
}

/** A verb a person can answer a decision with. */
export interface DecisionOption {
  verb: string;
  /** `optional`: the first word after the verb is its argument; the rest is the reason. */
  argument?: 'optional';
  /** Wins over every other answer on the version, because stopping is always safe. */
  stops?: boolean;
  /** What tolva does when this option is chosen, for the question people read. */
  summary?: string;
}

/** A kind of decision: its options, who may answer, and what happens without an answer. */
export interface Topic {
  id: string;
  options: readonly DecisionOption[];
  answeredBy: 'writers' | 'owners';
  /** `wait` keeps the decision open; any other verb applies after `afterDays`. */
  default: { verb: string; afterDays?: number };
}
