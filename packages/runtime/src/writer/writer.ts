import {
  continues,
  renderWrite,
  settleWrite,
  stoppedWhileHeld,
  writeEvent,
  type Write,
  type WriteAs,
  type WriteLimitName,
  type WriteRecord,
} from '@tolva/core';
import { slugOf, type Forge, type Identity } from '@tolva/forge';
import type { EventRecorder } from '../history/events.ts';
import { heldBy } from '../stage/hold.ts';
import { adaptWrite } from './adapt.ts';
import { rateLimit, refusal, unchanged } from './checks.ts';
import { observer, type Observe } from './observe.ts';
import { perform, type Pusher } from './perform.ts';

/** A write record plus the error the forge or git threw, which never reaches the run log. */
export interface Written extends WriteRecord {
  error?: unknown;
}

/** The only holder of the forge's write methods: every write a command makes goes through it. */
export interface Writer {
  /** Runs the writes in order and stops at the first one that is not applied. */
  write(batch: readonly Write[]): Promise<Written[]>;
}

export interface WriterOptions {
  /** The forge per identity: `tolva` is the configured credential, `person` the owner's own. */
  forges: Partial<Record<WriteAs, Forge>>;
  dryRun: boolean;
  events: EventRecorder;
  push: Pusher;
  /** Rate limits per limit name, counted from `events`; the defaults without it. */
  limits?: Readonly<Record<WriteLimitName, number>>;
  clock?: () => Date;
}

export function createWriter(options: WriterOptions): Writer {
  return { write: (batch) => writeBatch(options, batch) };
}

/** Throws the first error a write failed with, for commands that fail when a write does. */
export function throwFailure(records: readonly Written[]): void {
  const failed = records.find((record) => record.outcome === 'failed' && record.error);
  if (failed) throw failed.error;
}

async function writeBatch(options: WriterOptions, batch: readonly Write[]): Promise<Written[]> {
  const held = await holdOf(options, batch);
  const observe = observer(options.forges);
  return batch.reduce<Promise<Written[]>>(async (pending, write) => {
    const done = await pending;
    if (done.some((record) => !continues(record.outcome))) return done;
    const record = await writeOne(options, write, { held, observe });
    if (record.outcome === 'applied') observe.follow(record.write);
    recordEvent(options, record);
    return [...done, record];
  }, Promise.resolve([]));
}

interface BatchFacts {
  held: string | undefined;
  observe: Observe;
}

async function writeOne(options: WriterOptions, raw: Write, facts: BatchFacts): Promise<Written> {
  const forge = options.forges[raw.as];
  const write = renderWrite(adaptWrite(raw, forge));
  const base = { write, ...identityOf(forge?.identity) };
  const refused = refusal(write, forge);
  if (refused !== undefined || !forge)
    return { ...base, outcome: 'refused', reason: refused ?? '' };
  if (facts.held && stoppedWhileHeld.includes(write.kind))
    return { ...base, outcome: 'held', reason: facts.held };
  const limited = rateLimit(options, write, forge);
  if (limited) return { ...base, outcome: 'limited', reason: limited };
  try {
    return { ...base, ...(await checkedAndPerformed(options, forge, write, facts.observe)) };
  } catch (error) {
    return { ...base, outcome: 'failed', reason: messageOf(error), error };
  }
}

async function checkedAndPerformed(
  options: WriterOptions,
  forge: Forge,
  write: Write,
  observe: Observe,
): Promise<Written> {
  const observation = await observe(write);
  if (observation?.stale)
    return { write, observed: observation.facts, outcome: 'stale', reason: observation.stale };
  const settled = {
    write: settleWrite(write, observation?.facts),
    ...(observation && { observed: observation.facts }),
  };
  if (observation && unchanged(settled.write, observation.facts))
    return { ...settled, outcome: 'unchanged' };
  if (options.dryRun) return { ...settled, outcome: 'dry-run' };
  return { ...settled, ...(await perform(forge, settled.write, options.push)) };
}

async function holdOf(options: WriterOptions, batch: readonly Write[]) {
  const forge = options.forges.tolva ?? options.forges.person;
  const stoppable = batch.some((write) => stoppedWhileHeld.includes(write.kind));
  return stoppable && forge ? heldBy(forge) : undefined;
}

/** The run log gets the record without the thrown error, which may hold anything. */
function recordEvent(options: WriterOptions, written: Written) {
  const { forges } = options;
  const forge = forges[written.write.as] ?? forges.tolva ?? forges.person;
  const record = Object.fromEntries(
    Object.entries(written).filter(([key]) => key !== 'error'),
  ) as WriteRecord;
  if (forge) options.events.record(writeEvent(slugOf(forge.repo), record));
}

function identityOf(identity: Identity | undefined) {
  if (!identity) return {};
  return { identity: identity.kind === 'app' ? `app:${identity.slug}` : `user:${identity.source}` };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
