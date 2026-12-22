import {
  definitionsOf,
  summaryMarker,
  withDiscussion,
  type Write,
  type WriteKind,
  type WriteOf,
} from '@tolva/core';
import type { Forge, PushTarget, ThreadKind } from '@tolva/forge';

/** Pushes a local commit to a remote branch, leasing on the SHA the branch is expected at. */
export type Pusher = (request: PushRequest) => Promise<PushResult>;

export interface PushRequest {
  branch: string;
  commit: string;
  /** The SHA the remote branch must be at; null when it must not exist yet. */
  lease: string | null;
  /** The forge's push target and credential; absent pushes go to origin. */
  target?: PushTarget;
  /** Push options git passes to the forge (`-o`). */
  options?: string[];
}

export type PushResult = { pushed: true } | { pushed: false; reason: string };

export type Performed =
  | { outcome: 'applied'; ref?: string; number?: number }
  | { outcome: 'failed' | 'stale'; reason: string };

/** Turns one rendered write into its forge call or push. */
export function perform(forge: Forge, write: Write, push: Pusher): Promise<Performed> {
  const run = performers[write.kind] as (context: Context<Write>) => Promise<Performed>;
  const { kind, number = 0 } = write.subject;
  return run({ forge, write, push, number, ...threadOf(kind) });
}

/** The thread a write's subject names, so a forge numbering the two apart addresses the right one. */
function threadOf(kind: string): { thread?: ThreadKind } {
  return kind === 'pull' || kind === 'issue' ? { thread: kind } : {};
}

interface Context<W extends Write> {
  forge: Forge;
  write: W;
  push: Pusher;
  number: number;
  thread?: ThreadKind;
}

type Performers = { [K in WriteKind]: (context: Context<WriteOf<K>>) => Promise<Performed> };

const performers: Performers = {
  comment: async ({ forge, write, number, thread }) =>
    applied(await forge.comment(number, write.payload.body, thread)),
  'summary-comment': async ({ forge, write: { payload }, number, thread }) =>
    applied(await forge.upsertComment(number, summaryMarker(payload.marker), payload.body, thread)),
  answer: async ({ forge, write, number, thread }) =>
    applied(await forge.comment(number, write.payload.body, thread)),
  label: async ({ forge, write: { payload }, number, thread }) => {
    await Promise.all(payload.remove.map((label) => forge.removeLabel(number, label, thread)));
    if (payload.add.length > 0) await addLabels(forge, number, payload.add, thread);
    return applied();
  },
  status: async ({ forge, write: { payload } }) => {
    await forge.setStatus(payload.sha, payload.context, payload.state, payload.description);
    return applied(payload.state);
  },
  'check-run': async ({ forge, write: { payload } }) => {
    if (!forge.setCheckRun) return { outcome: 'failed', reason: 'the forge posts no check runs' };
    return applied(await forge.setCheckRun(payload));
  },
  review: async ({ forge, write: { payload }, number }) => {
    const { commit: commitId, body, comments } = payload;
    return applied(await forge.createReview(number, { commitId, body, comments }));
  },
  'issue-create': async ({ forge, write: { payload } }) => {
    const { title, body, labels } = payload;
    const issue = await forge.createIssue({ title, body, labels });
    return { outcome: 'applied', ref: issue.url, number: issue.number };
  },
  'issue-update': async ({ forge, write: { payload }, number }) => {
    const { title, body, labels } = payload;
    if (title !== undefined || body !== undefined)
      await forge.updateIssue(number, {
        ...(title !== undefined && { title }),
        ...(body !== undefined && { body }),
      });
    if (labels.length > 0) await forge.addLabels(number, labels, 'issue');
    return applied();
  },
  'issue-close': async ({ forge, number }) => {
    await forge.updateIssue(number, { state: 'closed' });
    return applied();
  },
  'discussion-summary': async ({ forge, write: { payload }, number }) => {
    const { body: summary, round, spec, plan } = payload;
    const { body } = await forge.issue(number, 'issue');
    const mark = {
      round,
      ...(spec !== undefined && { spec }),
      ...(plan !== undefined && { plan }),
    };
    await forge.updateIssue(number, { body: withDiscussion(body, mark, summary) });
    return applied();
  },
  'pull-open': async ({ forge, write: { payload } }) => {
    const { branch: head, base, title, body } = payload;
    const open = await forge.findOpenPullRequest(head);
    if (open) await forge.updateBody(open.number, body);
    const pull = open ?? (await forge.createPullRequest({ head, base, title, body }));
    return { outcome: 'applied', ref: pull.url, number: pull.number };
  },
  'pull-body': async ({ forge, write, number }) => {
    await forge.updateBody(number, write.payload.body);
    return applied('body');
  },
  push: async ({ forge, write: { payload, expected }, push }) => {
    const target = await forge.pushTarget?.();
    const { branch, commit } = payload;
    const options = payload.skipCi ? target?.skipCiOptions : undefined;
    const pushed = await push({
      branch,
      commit,
      lease: expected.ref ?? null,
      ...(target && { target }),
      ...(options?.length && { options }),
    });
    return pushed.pushed ? applied(payload.commit) : { outcome: 'stale', reason: pushed.reason };
  },
  'update-branch': async ({ forge, write, number }) => {
    await forge.updateBranch(number, write.expected.head ?? '');
    return applied();
  },
  'pull-close': async ({ forge, number }) => {
    if (!forge.closePullRequest)
      return { outcome: 'failed', reason: 'the forge cannot close pull requests' };
    await forge.closePullRequest(number);
    return applied();
  },
  merge: async ({ forge, write: { payload }, number }) => {
    const merged = await forge.merge(number, payload.sha, payload.title);
    if (!merged.merged) return { outcome: 'failed', reason: merged.message };
    return applied(merged.sha ?? '');
  },
  release: async ({ forge, write: { payload } }) => {
    if (!forge.createRelease) return { outcome: 'failed', reason: 'the forge makes no releases' };
    return applied(await forge.createRelease(payload));
  },
};

/** Removed before added, so a swap never shows both; labels tolva defines are created first. */
async function addLabels(
  forge: Forge,
  number: number,
  labels: string[],
  thread?: ThreadKind,
): Promise<void> {
  const known = definitionsOf(labels);
  if (known.length > 0) await forge.ensureLabels?.(known);
  await forge.addLabels(number, labels, thread);
}

function applied(ref?: string): Performed {
  return { outcome: 'applied', ...(ref !== undefined && { ref }) };
}
