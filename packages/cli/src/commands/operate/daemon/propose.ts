import { workItem, type WorkItem, type WorkKind } from '@tolva/core';
import type { OpenPullRequest } from '@tolva/forge';
import { casesDue } from './cases-due.ts';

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
  | 'cases'
  | 'promote'
  | 'release';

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
  /** The default branch commit the refreshed clone is at, when the sweep read it. */
  base?: string | undefined;
  ideas?: IdeaCounts | undefined;
  /** Ideas in Build discussion due a round: never discussed, or a person wrote since the last. */
  discussions?: number | undefined;
  /** Planned issues ready to implement while Build's WIP has room. */
  implementations?: number | undefined;
  /** Whether the record item passes `--runtime`: the default branch opts in, the owner allows. */
  recordRuntime?: boolean | undefined;
  /** Features on the default branch with claims no case names, when the cases loop runs. */
  uncovered?: number | undefined;
  /** Whether the default branch opts in to proposed claims, when the cases loop runs. */
  proposeClaims?: boolean | undefined;
  /** Whether a release is due or a merged candidate waits for its tag, when the release loop runs. */
  release?: boolean | undefined;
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
  cases: 'cases',
  promote: 'promote',
  release: 'release',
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
  'build-implement': 'stage:build',
  cases: 'feature:cases',
  promote: 'feature:promote',
  release: 'stage:release',
};

const repositoryLoops: readonly Loop[] = [
  'record',
  'learn',
  'improve',
  'decisions',
  'triage',
  'build',
  'promote',
  'release',
];
const source = { trigger: 'sweep' };

/** The items the enabled loops propose for one swept repository, as the sweep sees it today. */
export function propose(swept: Swept, loops: readonly Loop[]): WorkItem[] {
  const pullLoops = loops.filter((loop) => !repositoryLoops.includes(loop));
  const repository = loops
    .filter((loop) => repositoryLoops.includes(loop))
    .flatMap((loop) => kindsDue(swept, loop).map((kind) => repositoryItem(swept.slug, kind)));
  const pulls = swept.pulls.flatMap((pull) =>
    pullLoops
      .filter((loop) => loop !== 'cases' || casesDue(pull, swept))
      .map((loop) => pullItem(swept.slug, pull, loop)),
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
function repositoryItem(repo: string, kind: WorkKind): WorkItem {
  const facts = kind === 'build-round' ? { waiting: 'person' as const } : {};
  return workItem({ repo, subject: { kind: 'repository' }, kind, version: '', facts, source });
}

/**
 * The kinds a repository loop proposes: Build a round while a discussion is due one, and its
 * implementation while a planned issue is ready and its WIP has room, as separate items.
 */
function kindsDue(swept: Swept, loop: Loop): WorkKind[] {
  if (loop !== 'build') return hasWork(swept, loop) ? [loopKinds[loop]] : [];
  return [
    ...((swept.discussions ?? 0) > 0 ? (['build-round'] as const) : []),
    ...((swept.implementations ?? 0) > 0 ? (['build-implement'] as const) : []),
  ];
}

/**
 * Triage has work while an idea is untriaged or waits for an owner's answer, release while a
 * release is due or a merged candidate waits for its tag; the others always.
 */
function hasWork({ ideas, release }: Swept, loop: Loop): boolean {
  if (loop === 'release') return release === true;
  return loop !== 'triage' || (ideas?.untriaged ?? 0) + (ideas?.asking ?? 0) > 0;
}

/**
 * Whether a proposed item is worth running once its facts are known: a `triage` item with no
 * untriaged idea runs only to apply answers, so only while a person's `/tolva` command waits.
 */
export function worthRunning(item: WorkItem, swept: Swept): boolean {
  if (item.kind !== 'triage') return true;
  return (swept.ideas?.untriaged ?? 0) > 0 || item.facts.waiting === 'person';
}
