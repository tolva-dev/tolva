import { workItem, type WorkItem, type WorkKind } from '@tolva/core';
import type { OpenPullRequest } from '@tolva/forge';

export type Loop =
  | 'record'
  | 'review'
  | 'revise'
  | 'land'
  | 'learn'
  | 'improve'
  | 'decisions'
  | 'triage'
  | 'build'
  | 'promote';

/** The repository's open ideas as the sweep counted them, when the triage loop runs. */
export interface IdeaCounts {
  untriaged: number;
  /** Triaged ideas that wait for an owner's `/tolva discuss`, `park`, or `drop`. */
  asking: number;
}

/** One repository as the sweep read it: its clone and its open, non-draft pull requests. */
export interface Swept {
  slug: string;
  path: string;
  pulls: OpenPullRequest[];
  ideas?: IdeaCounts | undefined;
  /** Ideas in Build discussion due a round: never discussed, or a person wrote since the last. */
  discussions?: number | undefined;
  /** Whether the record item passes `--runtime`: the default branch opts in, the owner allows. */
  recordRuntime?: boolean | undefined;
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
  triage: 'triage',
  build: 'build-round',
  promote: 'promote',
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
  triage: 'repo:triage',
  'build-round': 'stage:build',
  promote: 'feature:promote',
};

const repositoryLoops: readonly Loop[] = [
  'record',
  'learn',
  'improve',
  'decisions',
  'triage',
  'build',
  'promote',
];
const source = { trigger: 'sweep' };

/** The items the enabled loops propose for one swept repository, as the sweep sees it today. */
export function propose(swept: Swept, loops: readonly Loop[]): WorkItem[] {
  const pullLoops = loops.filter((loop) => !repositoryLoops.includes(loop));
  const repository = loops
    .filter((loop) => repositoryLoops.includes(loop) && hasWork(swept, loop))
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

/** A Build round always answers a person: an owner who started the discussion or replied in it. */
function repositoryItem(repo: string, loop: Loop): WorkItem {
  const kind = loopKinds[loop];
  const facts = loop === 'build' ? { waiting: 'person' as const } : {};
  return workItem({ repo, subject: { kind: 'repository' }, kind, version: '', facts, source });
}

/**
 * Triage has work while an idea is untriaged or waits for an owner's answer, Build while a
 * discussion is due a round; the other repository loops always propose.
 */
function hasWork({ ideas, discussions }: Swept, loop: Loop): boolean {
  if (loop === 'triage') return (ideas?.untriaged ?? 0) + (ideas?.asking ?? 0) > 0;
  if (loop === 'build') return (discussions ?? 0) > 0;
  return true;
}

/**
 * Whether a proposed item is worth running once its facts are known: a `triage` item with no
 * untriaged idea runs only to apply answers, so only while a person's `/tolva` command waits.
 */
export function worthRunning(item: WorkItem, swept: Swept): boolean {
  if (item.kind !== 'triage') return true;
  return (swept.ideas?.untriaged ?? 0) > 0 || item.facts.waiting === 'person';
}
