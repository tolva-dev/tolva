import type { PullRequest } from '@tolva/forge';
import type { PlannedFile } from './body.ts';
import { identityLines, type InitIdentity } from './identity.ts';

export interface InitResult {
  branch: string;
  base: string;
  files: PlannedFile[];
  pullRequest?: PullRequest;
  alreadyOpen: boolean;
  /** Who tolva will act as on the repository; absent when a setup pull request is already open. */
  identity?: InitIdentity;
  repo?: string;
  draft?: {
    agent: string;
    features: number;
    knowledge?: boolean;
    error?: string;
    stopped?: string;
  };
  investigation?: InitInvestigation;
  update?: InitUpdate;
}

/** What `--update` added to the commented-out runtime setup, or why it could not read it. */
export interface InitUpdate {
  added: string[];
  unreadable?: string;
  /** What happened to `.tolva/knowledge.md`. */
  knowledge?: KnowledgeOutcome;
  /** What happened to the purpose and the workflow, the files tolva wrote whole. */
  generated?: GeneratedOutcome[];
}

/** A file tolva wrote whole on `--update`: rewritten, current, or left to the owner. */
export interface GeneratedOutcome {
  path: string;
  kind: 'refreshed' | 'unchanged' | 'edited' | 'missing';
}

/** `.tolva/knowledge.md` on `--update`: created, its marked sections refreshed, or left alone. */
export type KnowledgeOutcome =
  | { kind: 'created' }
  | { kind: 'refreshed'; sections: string[] }
  | { kind: 'unchanged' }
  | { kind: 'unreadable'; reason: string };

/** What `--investigate` added to the suggested runtime and what it dropped. */
export interface InitInvestigation {
  agent: string;
  /** `setup` and the names of smoke checks the agent found that files did not declare. */
  added: string[];
  rejected: string[];
  error?: string;
  stopped?: string;
}

export function renderInit(result: InitResult): string {
  if (result.alreadyOpen) return `A setup pull request is already open: ${result.pullRequest?.url}`;
  if (result.update) return renderUpdate(result, result.update);
  const files = result.files.map(
    (file) => `  ${file.action === 'create' ? 'create' : 'keep  '}  ${file.path}`,
  );
  const identity = result.identity ? identityLines(result.identity, result.repo ?? '') : [];
  if (!result.files.some((file) => file.action === 'create'))
    return ['Already set up:', ...files, '', ...identity].join('\n');
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : `Would open a pull request from ${result.branch}`;
  const agents = [...investigationLines(result.investigation), ...draftLine(result.draft)];
  return [`Files against ${result.base}:`, ...files, '', ...identity, ...agents, next].join('\n');
}

function renderUpdate(result: InitResult, update: InitUpdate): string {
  const agents = [...investigationLines(result.investigation), ...draftLine(result.draft)];
  const lines = [
    ...configLines(result.base, update),
    ...knowledgeLines(result.base, update),
    ...generatedLines(update),
  ];
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : `Would open a pull request from ${result.branch}`;
  const changed =
    update.added.length > 0 ||
    /created|refreshed/.test(update.knowledge?.kind ?? '') ||
    (update.generated ?? []).some((file) => file.kind === 'refreshed');
  const tail = changed ? [next] : [`The recorded setup on ${result.base} is up to date.`];
  return [...agents, ...lines, ...tail].join('\n');
}

function configLines(base: string, { added, unreadable }: InitUpdate): string[] {
  if (unreadable) return [`.tolva/config.yml on ${base} is unreadable: ${unreadable}`];
  return added.length > 0
    ? [`Suggested in .tolva/config.yml, commented out: ${added.join(', ')}`]
    : [];
}

function knowledgeLines(base: string, { knowledge }: InitUpdate): string[] {
  if (knowledge?.kind === 'created') return ['Proposed .tolva/knowledge.md.'];
  if (knowledge?.kind === 'refreshed')
    return [`Refreshed in .tolva/knowledge.md: ${knowledge.sections.join(', ')}`];
  if (knowledge?.kind === 'unreadable')
    return [`.tolva/knowledge.md on ${base} is left alone: ${knowledge.reason}`];
  return [];
}

function generatedLines({ generated = [] }: InitUpdate): string[] {
  const refreshed = generated.filter((file) => file.kind === 'refreshed').map((file) => file.path);
  const edited = generated.filter((file) => file.kind === 'edited').map((file) => file.path);
  return [
    ...(refreshed.length > 0 ? [`Refreshed, nobody had edited them: ${refreshed.join(', ')}`] : []),
    ...(edited.length > 0
      ? [`Left to their owner, edited since tolva wrote them: ${edited.join(', ')}`]
      : []),
  ];
}

function investigationLines(investigation: InitInvestigation | undefined): string[] {
  if (!investigation) return [];
  const { agent, error, stopped, added, rejected } = investigation;
  if (error) return [`Investigation by ${agent} failed (${error}); files' suggestion used alone.`];
  if (stopped) return [`Investigation by ${agent} ${stopped}; files' suggestion used alone.`];
  const found = added.length > 0 ? added.join(', ') : 'nothing new';
  const dropped = rejected.map((reason) => `  dropped ${reason}`);
  return [`Investigated by ${agent}: ${found}, commented out in .tolva/config.yml.`, ...dropped];
}

function draftLine(draft: InitResult['draft']): string[] {
  if (!draft) return [];
  if (draft.error)
    return [`Draft by ${draft.agent} failed (${draft.error}); templates used instead.`];
  if (draft.stopped) return [`Draft by ${draft.agent} ${draft.stopped}; templates used instead.`];
  const knowledge = draft.knowledge ? ', knowledge,' : '';
  return [
    `Drafted by ${draft.agent}: purpose${knowledge} and ${draft.features} feature(s), all proposed.`,
  ];
}
