import { order, workItem, type SchedulerPolicy } from '@tolva/core';
import { slugOf, type ForgeView, type PullRequestDetails } from '@tolva/forge';
import { isVerified, isVerifying, landDecision, waitingOn, type LandRules } from './gates.ts';

export interface TrainContext {
  land: LandRules;
  policy: SchedulerPolicy;
  now: Date;
}

/** A pull request in the merge train: land-eligible, and verified or being verified again. */
interface Member {
  pull: PullRequestDetails;
  /** Verified on the current base or in flight on it, so its item is a merge, not an update. */
  ready: boolean;
}

/**
 * The pull request ahead of this behind one in its repository's merge train, if any. Only the head
 * of the line is updated; updating every behind pull request at once leaves all but one behind again.
 */
export async function aheadInTrain(
  forge: ForgeView,
  pull: PullRequestDetails,
  train: TrainContext,
): Promise<number | undefined> {
  const others = (await forge.openPullRequests()).filter(
    (each) => !each.draft && each.number !== pull.number,
  );
  const members = await Promise.all(others.map((each) => memberOf(forge, each.number, train)));
  const line = [{ pull, ready: false }, ...members.filter((each) => each !== undefined)];
  const head = headOf(slugOf(forge.repo), line, train);
  return head === pull.number ? undefined : head;
}

async function memberOf(
  forge: ForgeView,
  number: number,
  train: TrainContext,
): Promise<Member | undefined> {
  const pull = await forge.pullRequest(number);
  if (pull.draft || pull.mergeability === 'conflict') return;
  const checks = await forge.checks(pull.headSha);
  const waiting = waitingOn(checks);
  if (waiting && waiting.state !== 'pending') return;
  const verified = isVerified(checks);
  const verifying = isVerifying(checks);
  if (!verified && !verifying) return;
  if (pull.mergeability === 'blocked' && !verifying) return;
  if ((await landDecision(pull, forge, train.land)).action !== 'merge') return;
  return { pull, ready: readyOf(pull, verified, verifying) };
}

/**
 * Verified on the current base, or in flight: being verified again on it after its update. An
 * in-flight head keeps its place at the front, so an older pull request that becomes eligible
 * meanwhile waits behind it instead of being updated as well (the forge reports a head whose
 * required checks are running as blocked or not computed yet).
 */
function readyOf(pull: PullRequestDetails, verified: boolean, verifying: boolean): boolean {
  if (verified && pull.mergeability === 'clean') return true;
  return verifying && pull.mergeability !== 'behind';
}

/** The train's order is the scheduler's: merges first, then updates, each oldest first. */
function headOf(repo: string, line: Member[], train: TrainContext): number | undefined {
  const items = line.map(({ pull, ready }) =>
    workItem({
      repo,
      subject: { kind: 'pull', number: pull.number },
      kind: ready ? 'merge' : 'update-base',
      version: pull.headSha,
      facts: pull.createdAt ? { since: pull.createdAt } : {},
      source: { trigger: 'land' },
    }),
  );
  const [first] = order(items, { [repo]: train.policy }, train.now);
  return first?.item.subject.kind === 'pull' ? first.item.subject.number : undefined;
}
