import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { workSubjectText, type WorkSubject } from '@tolva/core';
import { slugOf, type Forge } from '@tolva/forge';
import { CliError } from '../cli/errors.ts';
import { sharedTempBase } from '../storage/temp.ts';
import { acquireLock, LockBusy, type HeldLock } from './lock-file.ts';

type Env = Record<string, string | undefined>;
export type Release = () => Promise<void>;
type ForgeFactory = (cwd: string, env: Env) => Promise<Forge>;

const holds = new Map<string, { count: number; ready: Promise<HeldLock> }>();

/**
 * Holds the advisory lock of one subject (a repository's pull request, or the repository itself),
 * keyed as the daemon reserves subjects (`workSubjectText`), so a person's `stage:*` command and
 * the daemon's never work on one subject at once. Within a process the hold is re-entrant: the
 * daemon holds it for an item, and the command it runs in-process joins that hold.
 */
export async function holdSubject(key: string, env: Env): Promise<Release> {
  const existing = holds.get(key);
  const hold = existing ?? { count: 0, ready: lockFor(key, env) };
  hold.count += 1;
  holds.set(key, hold);
  try {
    await hold.ready;
  } catch (error) {
    if (holds.get(key) === hold) holds.delete(key);
    throw busy(key, error);
  }
  return () => release(key, hold);
}

/**
 * Runs a stage command holding its subject: the lock is taken once the command opened its forge
 * and so knows the repository, and released however the command ends. No subject, no lock.
 */
export async function withSubjectLock<T>(
  env: Env,
  subject: WorkSubject | undefined,
  forgeFor: ForgeFactory,
  use: (forgeFor: ForgeFactory) => Promise<T>,
): Promise<T> {
  if (!subject) return use(forgeFor);
  const releases: Release[] = [];
  const locking: ForgeFactory = async (cwd, forgeEnv) => {
    const forge = await forgeFor(cwd, forgeEnv);
    const key = workSubjectText(slugOf(forge.repo), subject);
    if (releases.length === 0) releases.push(await holdSubject(key, env));
    return forge;
  };
  try {
    return await use(locking);
  } finally {
    await Promise.all(releases.map((each) => each()));
  }
}

/** The pull request a command's first argument names, as a subject; none when it names none. */
export function pullSubject(argument: string | undefined): WorkSubject | undefined {
  const number = Number(argument?.replace(/^#/, ''));
  return Number.isInteger(number) && number > 0 ? { kind: 'pull', number } : undefined;
}

export const repositoryWork: WorkSubject = { kind: 'repository' };

async function lockFor(key: string, env: Env): Promise<HeldLock> {
  const name = createHash('sha256').update(key).digest('hex').slice(0, 32);
  return acquireLock(join(await sharedTempBase(env), `subject-${name}.lock`));
}

async function release(key: string, hold: { count: number; ready: Promise<HeldLock> }) {
  hold.count -= 1;
  if (hold.count > 0) return;
  if (holds.get(key) === hold) holds.delete(key);
  await (await hold.ready).release();
}

function busy(key: string, error: unknown): unknown {
  if (!(error instanceof LockBusy)) return error;
  const by = error.owner ? `pid ${error.owner.pid}` : 'another process';
  return new SubjectBusy(`${key} is being worked on by ${by}; try again once it finishes`);
}

/** Another live process holds the subject. */
export class SubjectBusy extends CliError {}
