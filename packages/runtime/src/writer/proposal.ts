import {
  repositorySubject,
  writeEffect,
  type Effect,
  type ImproveMarker,
  type ReleaseMarker,
  type Write,
  type WriteSource,
} from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import { throwFailure, type Writer, type Written } from './writer.ts';

/** A local commit proposed as a pull request from a branch tolva owns. */
export interface Proposal {
  branch: string;
  commit: string;
  /** Where the remote branch is now, from `remoteBranch`; null when it does not exist. */
  remote: string | null;
  base: string;
  title: string;
  body: string;
  improve?: ImproveMarker;
  /** The work type a Build pull request's recipe did, for the body's work-type marker. */
  workType?: string;
  /** The features a claim cases pull request adds cases to, for the body's markers. */
  cases?: string[];
  /** The version a release candidate proposes, for the body's release marker. */
  release?: ReleaseMarker;
}

export type Proposed =
  | { outcome: 'opened'; number: number; url: string }
  | { outcome: 'held' | 'stale' | 'refused'; reason: string };

/** Pushes the commit with a lease on where the branch was, then opens its pull request. */
export function proposalWrites(proposal: Proposal, source: WriteSource): Write[] {
  const { branch, commit, remote, base, title, body, improve, workType, cases, release } = proposal;
  const common = { subject: repositorySubject, as: 'tolva' as const, source };
  const pull = {
    branch,
    base,
    title,
    body,
    ...(improve && { improve }),
    ...(workType && { workType }),
    ...(cases && { cases }),
    ...(release && { release }),
  };
  return [
    { ...common, kind: 'push', payload: { branch, commit }, expected: { ref: remote } },
    { ...common, kind: 'pull-open', payload: pull, expected: {} },
  ];
}

/** A proposal's writes on a dry run, which does not make the commit they would push. */
export function plannedProposal(branch: string): Effect[] {
  return ['push', 'pull-request'].map((kind) => ({ kind, target: branch, applied: false }));
}

/** What became of a proposal's writes; a failed write throws its error. */
export function proposedBy(records: readonly Written[]): Proposed {
  throwFailure(records);
  const last = records.at(-1);
  if (records.length === 2 && last?.outcome === 'applied')
    return { outcome: 'opened', number: last.number ?? 0, url: last.ref ?? '' };
  const outcome = last?.outcome === 'held' || last?.outcome === 'refused' ? last.outcome : 'stale';
  return { outcome, reason: last?.reason ?? 'the push was not made' };
}

/** Writes the proposal and returns its pull request; one the writer did not open throws. */
export async function openProposal(writer: Writer, proposal: Proposal, source: WriteSource) {
  const { branch, commit } = proposal;
  const records = await writer.write(proposalWrites(proposal, source));
  const proposed = proposedBy(records);
  const effects = [commitEffect(branch, true, commit), ...records.map(writeEffect)];
  if (proposed.outcome !== 'opened') throw new CliError(`${branch}: ${proposed.reason}`);
  return { pullRequest: { number: proposed.number, url: proposed.url }, effects };
}

/** The commit a proposal pushes from its branch, or would on a dry run. */
export function commitEffect(branch: string, applied: boolean, commit?: string): Effect {
  return { kind: 'commit', target: branch, applied, ...(commit && { ref: commit }) };
}
