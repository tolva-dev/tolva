import type { Severity } from '@tolva/plugin';
import type { Subject } from '../events/subjects.ts';
import type { Expected } from '../flow/reconcile.ts';
import type { CheckConclusion } from '../judgment/verify.ts';
import type { DecisionMark } from '../outbound/decision-marker.ts';
import type { ImproveMarker } from '../outbound/improve-marker.ts';
import type { ReleaseMarker } from '../outbound/release-marker.ts';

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
   * `head` binds the comment to a head with the revise marker, and to `base` when given; `blocked`
   * binds it with the blocked marker instead, which stops Revise on that head without counting as
   * an attempt, and `update` with the marker of a base brought in, which is no attempt either.
   */
  comment: {
    body: string;
    head?: string;
    base?: string;
    verbatim?: boolean;
    blocked?: boolean;
    update?: boolean;
  };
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
  /**
   * `decision` adds the decision marker after the body; `role` names what the issue is for, such
   * as `decision`, and some rate limits count by it.
   */
  'issue-create': {
    fingerprint: string;
    title: string;
    body: string;
    labels: string[];
    decision?: DecisionMark;
    role?: string;
  };
  /**
   * With `body`, the body is rendered as for a create. With `decision` and no `body`, only the
   * decision marker in the body the writer re-reads is rewritten in place.
   */
  'issue-update': {
    fingerprint: string;
    title?: string;
    body?: string;
    labels: string[];
    decision?: DecisionMark;
  };
  'issue-close': { fingerprint?: string; reason?: string };
  /**
   * A Build discussion's running summary in an idea's body: the writer re-reads the body and
   * replaces only the part between the discussion markers, or puts it first, keeping the rest.
   */
  'discussion-summary': { body: string; round: number; spec?: string; plan?: string };
  /** Becomes a body update when a pull request from the branch is already open. */
  'pull-open': {
    branch: string;
    base: string;
    title: string;
    body: string;
    improve?: ImproveMarker;
    /** The work type a Build pull request's recipe did, kept in the body's work-type marker. */
    workType?: string;
    /** The features a claim cases pull request adds cases to, kept in its body's markers. */
    cases?: string[];
    /** The version a release candidate proposes, kept in its body's release marker. */
    release?: ReleaseMarker;
  };
  /** `head` binds the body to a head with the revise marker. */
  'pull-body': { body: string; head: string; verbatim?: boolean };
  /** `skipCi` asks the forge not to start CI for the push, as for the history branch. */
  push: { branch: string; commit: string; skipCi?: boolean };
  'update-branch': Record<string, never>;
  merge: { sha: string; title: string };
  /** Closes the pull request unmerged, as tolva does with a change Verify rejected. */
  'pull-close': Record<string, never>;
  /** Tags `sha` and publishes the forge release with the notes; a tag already released is kept. */
  release: { tag: string; sha: string; title: string; body: string };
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
  'pull-open',
  'pull-body',
  'push',
  'update-branch',
  'merge',
  'pull-close',
  'release',
];

/** Kinds allowed without expected facts; a fingerprint or branch search, or nothing, guards them. */
export const unguardedKinds: readonly WriteKind[] = [
  'comment',
  'answer',
  'issue-create',
  'pull-open',
  'release',
];
