import type { EventDraft } from '../events/run-event.ts';
import type { Effect } from '../flow/envelope.ts';
import type { WriteObserved } from './stale.ts';
import type { Write, WriteKind } from './write.ts';

export const writeOutcomes = [
  'applied',
  'unchanged',
  'stale',
  'held',
  'limited',
  'refused',
  'dry-run',
  'failed',
] as const;

export type WriteOutcome = (typeof writeOutcomes)[number];

/** What became of one write: the rendered write, its outcome, and the forge reference. */
export interface WriteRecord {
  write: Write;
  outcome: WriteOutcome;
  /** Who performed it, in words: `app:tolva-bot`, `user:gh`. Never a token. */
  identity?: string;
  /** The URL or SHA the forge returned. */
  ref?: string;
  /** The number of the issue a create opened. */
  number?: number;
  /** Why it was not applied. */
  reason?: string;
  observed?: WriteObserved;
}

/** Outcomes after which the next write of a batch may still run. */
export function continues(outcome: WriteOutcome): boolean {
  return outcome === 'applied' || outcome === 'unchanged' || outcome === 'dry-run';
}

/** The command envelope's effect for a write, so the output and the run log cannot disagree. */
export function writeEffect(record: WriteRecord): Effect {
  const { write, outcome } = record;
  const ref = outcome === 'applied' ? effectRef(record) : fingerprintOf(write);
  const kind = effectKinds[write.kind] ?? write.kind;
  return { kind, target: targetOf(record), applied: outcome === 'applied', ...(ref && { ref }) };
}

/** One `write` run log event per write. */
export function writeEvent(repo: string, record: WriteRecord): EventDraft {
  const { write, outcome, identity, ref, number, reason, observed } = record;
  const version = write.expected.head ?? null;
  const payload = {
    ...{ kind: write.kind, as: write.as, expected: write.expected, outcome },
    ...{ payload: write.payload as Record<string, unknown>, source: write.source },
    ...(identity !== undefined && { identity }),
    ...(ref !== undefined && { ref }),
    ...(number !== undefined && { number }),
    ...(reason !== undefined && { reason }),
    ...(observed !== undefined && { observed: factsOf(observed) }),
  };
  return { repo, subject: write.subject, version, kind: 'write', payload };
}

/** The observed facts without the body and title, which the rendered payload already covers. */
function factsOf(observed: WriteObserved): WriteObserved {
  return Object.fromEntries(
    Object.entries(observed).filter(([key]) => key !== 'body' && key !== 'title'),
  );
}

const effectKinds: Partial<Record<WriteKind, string>> = {
  'summary-comment': 'comment',
  'issue-create': 'open-issue',
  'issue-update': 'edit-issue',
  'issue-close': 'close-issue',
  'discussion-summary': 'edit-issue',
  'pull-body': 'body',
  'pull-open': 'pull-request',
  'pull-close': 'close-pull-request',
};

function targetOf({ write, number: created }: WriteRecord): string {
  const number = write.subject.number ?? created;
  if (write.kind === 'status' || write.kind === 'check-run')
    return `#${number}@${write.payload.sha.slice(0, 7)}`;
  if (write.kind === 'push' || write.kind === 'pull-open') return write.payload.branch;
  if (write.kind === 'issue-create' && number === undefined) return write.payload.fingerprint;
  return number === undefined ? write.subject.kind : `#${number}`;
}

function effectRef({ write, ref }: WriteRecord): string | undefined {
  if (write.kind === 'status') return write.payload.state;
  if (write.kind === 'check-run') return write.payload.conclusion;
  if (write.kind === 'label') return write.payload.add.join(',') || undefined;
  return fingerprintOf(write) ?? ref;
}

/** Ledger writes report the fingerprint they are about, applied or not. */
function fingerprintOf(write: Write): string | undefined {
  return 'fingerprint' in write.payload ? write.payload.fingerprint : undefined;
}
