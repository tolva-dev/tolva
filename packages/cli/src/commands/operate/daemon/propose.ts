import { workItem, type WorkItem, type WorkKind } from '@tolva/core';
import type { OpenPullRequest } from '@tolva/forge';

export type Loop = 'record' | 'review' | 'revise' | 'land' | 'learn' | 'improve' | 'decisions';

/** One repository as the sweep read it: its clone and its open, non-draft pull requests. */
export interface Swept {
  slug: string;
  path: string;
  pulls: OpenPullRequest[];
}

/** The kind each loop proposes; Land's command then decides between update, merge, and escalate. */
export const loopKinds: Readonly<Record<Loop, WorkKind>> = {
  record: 'record',
  review: 'review',
  revise: 'revise',
  land: 'merge',
  learn: 'learn',
  improve: 'improve',
  decisions: 'decision',
};

/** The command that does an item's work, by kind. */
export const commands: Readonly<Partial<Record<WorkKind, string>>> = {
  record: 'quality:record',
  review: 'stage:review',
  revise: 'stage:revise',
  merge: 'stage:land',
  learn: 'stage:learn',
  improve: 'stage:improve',
  decision: 'repo:decisions',
};

const repositoryLoops: readonly Loop[] = ['record', 'learn', 'improve', 'decisions'];
const source = { trigger: 'sweep' };

/** The items the enabled loops propose for one swept repository, as the sweep sees it today. */
export function propose(swept: Swept, loops: readonly Loop[]): WorkItem[] {
  const pullLoops = loops.filter((loop) => !repositoryLoops.includes(loop));
  const repository = loops
    .filter((loop) => repositoryLoops.includes(loop))
    .map((loop) => repositoryItem(swept.slug, loop));
  const pulls = swept.pulls.flatMap((pull) =>
    pullLoops.map((loop) => pullItem(swept.slug, pull, loop)),
  );
  return [...repository, ...pulls];
}

function pullItem(repo: string, pull: OpenPullRequest, loop: Loop): WorkItem {
  return workItem({
    repo,
    subject: { kind: 'pull', number: pull.number },
    kind: loopKinds[loop],
    version: pull.headSha,
    facts: pull.createdAt ? { since: pull.createdAt } : {},
    source,
  });
}

function repositoryItem(repo: string, loop: Loop): WorkItem {
  const kind = loopKinds[loop];
  return workItem({ repo, subject: { kind: 'repository' }, kind, version: '', facts: {}, source });
}
