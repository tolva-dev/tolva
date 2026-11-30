import { summaryMarker, type Write, type WriteKind, type WriteOf } from '@tolva/core';
import type { Forge } from '@tolva/forge';

/** Pushes a local commit to a remote branch, leasing on the SHA the branch is expected at. */
export type Pusher = (branch: string, commit: string, lease: string | null) => Promise<PushResult>;

export type PushResult = { pushed: true } | { pushed: false; reason: string };

export type Performed =
  | { outcome: 'applied'; ref?: string; number?: number }
  | { outcome: 'failed' | 'stale'; reason: string };

/** Turns one rendered write into its forge call or push. */
export function perform(forge: Forge, write: Write, push: Pusher): Promise<Performed> {
  const run = performers[write.kind] as (context: Context<Write>) => Promise<Performed>;
  return run({ forge, write, push, number: write.subject.number ?? 0 });
}

interface Context<W extends Write> {
  forge: Forge;
  write: W;
  push: Pusher;
  number: number;
}

type Performers = { [K in WriteKind]: (context: Context<WriteOf<K>>) => Promise<Performed> };

const performers: Performers = {
  comment: async ({ forge, write, number }) =>
    applied(await forge.comment(number, write.payload.body)),
  'summary-comment': async ({ forge, write: { payload }, number }) =>
    applied(await forge.upsertComment(number, summaryMarker(payload.marker), payload.body)),
  answer: async ({ forge, write, number }) =>
    applied(await forge.comment(number, write.payload.body)),
  label: async ({ forge, write: { payload }, number }) => {
    if (payload.add.length > 0) await forge.addLabels(number, payload.add);
    await Promise.all(payload.remove.map((label) => forge.removeLabel(number, label)));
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
    if (labels.length > 0) await forge.addLabels(number, labels);
    return applied();
  },
  'issue-close': async ({ forge, number }) => {
    await forge.updateIssue(number, { state: 'closed' });
    return applied();
  },
  'pull-body': async ({ forge, write, number }) => {
    await forge.updateBody(number, write.payload.body);
    return applied('body');
  },
  push: async ({ write: { payload, expected }, push }) => {
    const pushed = await push(payload.branch, payload.commit, expected.ref ?? null);
    return pushed.pushed ? applied(payload.commit) : { outcome: 'stale', reason: pushed.reason };
  },
  'update-branch': async ({ forge, write, number }) => {
    await forge.updateBranch(number, write.expected.head ?? '');
    return applied();
  },
  merge: async ({ forge, write: { payload }, number }) => {
    const merged = await forge.merge(number, payload.sha, payload.title);
    if (!merged.merged) return { outcome: 'failed', reason: merged.message };
    return applied(merged.sha ?? '');
  },
};

function applied(ref?: string): Performed {
  return { outcome: 'applied', ...(ref !== undefined && { ref }) };
}
