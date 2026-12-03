import type { WorkCost } from '../limits/cost.ts';
import { fingerprint } from '../signals/fingerprint.ts';

export const workKinds = [
  'verify',
  'review',
  'revise',
  'update-base',
  'regenerate',
  'merge',
  'escalate',
  'decision',
  'improve',
  'learn',
  'ledger',
  'record',
  'triage',
  'build-round',
  'build-implement',
  'cases',
  'promote',
  'release',
] as const;

export type WorkKind = (typeof workKinds)[number];

export type WorkSubject =
  | { kind: 'pull'; number: number }
  | { kind: 'issue'; number: number }
  | { kind: 'spec'; id: string }
  | { kind: 'repository' };

/** Inputs to priority only; never read by a loop's decide. */
export interface WorkFacts {
  /** When the subject started waiting on tolva, as an ISO date. */
  since?: string;
  /** Items that cannot move until this one does. */
  blocks?: number;
  /** `person` when a person asked, answered, or authored the change. */
  waiting?: 'person';
  /** When a decision defaults, as an ISO date. */
  deadline?: string;
  /** The proposing loop's own score; higher goes first. */
  score?: number;
  /** Improve: the hotspot score (0–100) of the chosen candidate's hottest file; breaks score ties. */
  hotspot?: number;
  risk?: 'low' | 'medium' | 'high';
}

/** Why the subject was looked at: an event or the periodic sweep. */
export interface WorkSource {
  trigger: string;
}

/** What a loop proposes: worth doing, never how, and carrying no write. */
export interface WorkItem {
  id: string;
  /** `owner/name`. */
  repo: string;
  subject: WorkSubject;
  kind: WorkKind;
  /** The head, issue revision, or default branch commit the item is for. */
  version: string;
  facts: WorkFacts;
  /** The estimate admission compares with what today's budgets have left; none until recorded. */
  cost?: WorkCost;
  source: WorkSource;
}

/** Kinds whose work the hold stops: they change code, branches, or history. */
export const heldKinds: readonly WorkKind[] = [
  'revise',
  'update-base',
  'regenerate',
  'merge',
  'improve',
  'learn',
  'build-round',
  'build-implement',
  'cases',
  'promote',
  'release',
];

export type WorkItemInput = Omit<WorkItem, 'id'>;

/** An item with its id, the fingerprint of kind, subject, and version: proposing twice is one item. */
export function workItem(input: WorkItemInput): WorkItem {
  const id = fingerprint(input.kind, workSubjectText(input.repo, input.subject), input.version);
  return { id, ...input };
}

/** The subject as text, such as `o/r#154`; the last tie-break of the order. */
export function workSubjectText(repo: string, subject: WorkSubject): string {
  if (subject.kind === 'pull') return `${repo}#${subject.number}`;
  if (subject.kind === 'issue') return `${repo} issue ${subject.number}`;
  if (subject.kind === 'spec') return `${repo} spec ${subject.id}`;
  return repo;
}

/** One item per id, the first proposal kept: proposing the same work twice merges it. */
export function collect(items: readonly WorkItem[]): WorkItem[] {
  return items.filter((item, index) => items.findIndex((each) => each.id === item.id) === index);
}
