import type { FileSystem, HistoryEntry, Signal } from './contract.ts';
import type { DecisionSubject } from './topics.ts';

/**
 * Asks decisions of one topic, the plugin's own or a built-in one, from the measured default
 * branch; `repo:decisions` asks them next to the breach decisions, under the same limits.
 */
export interface Asker {
  /** Unique among askers; `<plugin>:<name>` by convention. */
  id: string;
  /** The topic of every decision it asks. */
  topic: string;
  /** The decisions wanted now; an open one no longer returned is withdrawn. */
  ask(input: AskInput): readonly DecisionAsk[] | Promise<readonly DecisionAsk[]>;
  /** The effect of an applied option, as writes tolva performs; none records the answer only. */
  apply?(resolution: DecisionResolution): readonly DecisionWrite[] | undefined;
}

/** The default branch an asker reads, with the check that ran on it. */
export interface AskInput {
  fs: FileSystem;
  /** Every indicator of the check, in report order. */
  indicators: readonly AskedIndicator[];
  /** Recorded history of the default branch, oldest first. */
  records: readonly HistoryEntry[];
}

export interface AskedIndicator {
  id: string;
  summary: string;
  unit: string;
  value: number;
  best: number;
  status: 'ok' | 'dip' | 'near' | 'breach';
  signals: readonly Signal[];
}

/** One decision to ask, in plain text; tolva renders the options, the default, and the deadline. */
export interface DecisionAsk {
  /** With the topic, the decision's identity: one open decision per subject. */
  subject: DecisionSubject;
  /** What answers are bound to; a new version asks again. */
  version?: string;
  title: string;
  question: string;
  /** Facts behind the question, one line each. */
  facts: readonly string[];
}

/** The option tolva applies to a decision an asker asked. */
export interface DecisionResolution {
  topic: string;
  subject: DecisionSubject;
  version?: string;
  verb: string;
  argument?: string;
  reason?: string;
  /** Who chose it; absent when tolva applied the default. */
  by?: string;
  /** The decision issue, which tolva closes after the writes. */
  issue: number;
}

/**
 * A write an effect asks for: a comment or labels on the decision issue, or a new issue, opened
 * once per `key`.
 */
export type DecisionWrite =
  | { kind: 'comment'; body: string }
  | { kind: 'label'; add: readonly string[]; remove?: readonly string[] }
  | { kind: 'issue'; key: string; title: string; body: string; labels?: readonly string[] };
