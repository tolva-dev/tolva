import type { Severity } from '@tolva/plugin';
import type { Subject } from '../events/subjects.ts';
import type { Expected } from '../flow/reconcile.ts';
import type { CheckConclusion } from '../judgment/verify.ts';

/** A change that leaves the machine, as data; only the writer turns it into a forge call. */
export type Write = {
  [K in WriteKind]: {
    kind: K;
    subject: Subject;
    payload: WritePayloads[K];
    expected: WriteExpected;
    as: WriteAs;
    source: WriteSource;
  };
}[WriteKind];

export type WriteOf<K extends WriteKind> = Extract<Write, { kind: K }>;

/** Plain content per kind; text is rendered by the writer, never pre-rendered. */
export interface WritePayloads {
  /**
   * `head` binds the comment to a head with the revise marker; `blocked` binds it with the blocked
   * marker instead, which stops Revise on that head without counting as an attempt.
   */
  comment: { body: string; head?: string; verbatim?: boolean; blocked?: boolean };
  /** One comment per pull request and marker name, updated in place. */
  'summary-comment': { marker: string; body: string };
  /** A person's `/tolva …` line; it carries no tolva marker. */
  answer: { body: string };
  label: { add: string[]; remove: string[] };
  status: { sha: string; context: string; state: CheckConclusion; description: string };
  /** Posted as a `status` with the title as its description when the identity has no check runs. */
  'check-run': {
    sha: string;
    name: string;
    conclusion: CheckConclusion;
    title: string;
    summary: string;
    annotations: Annotation[];
  };
  /** `marker` lets a later head with the same patch reuse the verdict. */
  review: { commit: string; body: string; comments: ReviewLine[]; marker?: ReviewMarker };
  'issue-create': { fingerprint: string; title: string; body: string; labels: string[] };
  'issue-update': { fingerprint: string; title?: string; body?: string; labels: string[] };
  'issue-close': { fingerprint?: string; reason?: string };
  /** `head` binds the body to a head with the revise marker. */
  'pull-body': { body: string; head: string; verbatim?: boolean };
  push: { branch: string; commit: string };
  'update-branch': Record<string, never>;
  merge: { sha: string; title: string };
}

export type WriteKind = keyof WritePayloads;

export interface ReviewLine {
  path: string;
  line: number;
  body: string;
}

/** A finding shown on its line with a check run. */
export interface Annotation {
  path: string;
  line: number;
  severity: Severity;
  title?: string;
  message: string;
}

export interface ReviewMarker {
  patch: string;
  verdict: 'pass' | 'fail';
}

/** The facts a write depends on: a reconcile action's, plus a remote ref and a body revision. */
export interface WriteExpected extends Expected {
  /** The remote branch SHA a push leases on; null when the branch must not exist yet. */
  ref?: string | null;
  /** A digest of the body tolva last read, from `revisionOf`. */
  revision?: string;
}

/** `tolva` is the configured credential; `person` is the owner's own, for answers only. */
export type WriteAs = 'tolva' | 'person';

/** The command, reconcile action, or intent that asked for the write. */
export interface WriteSource {
  command: string;
  action?: string;
  intent?: string;
}

/** Kinds the hold stops: every write that changes code, branches, or history. */
export const stoppedWhileHeld: readonly WriteKind[] = [
  'pull-body',
  'push',
  'update-branch',
  'merge',
];

/** Kinds allowed without expected facts; a fingerprint search or nothing guards them. */
export const unguardedKinds: readonly WriteKind[] = ['comment', 'answer', 'issue-create'];
