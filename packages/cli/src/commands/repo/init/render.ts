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
  draft?: { agent: string; features: number; error?: string; stopped?: string };
  investigation?: InitInvestigation;
  update?: InitUpdate;
}

/** What `--update` added to the commented-out runtime setup, or why it could not read it. */
export interface InitUpdate {
  added: string[];
  unreadable?: string;
}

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

function renderUpdate(result: InitResult, { added, unreadable }: InitUpdate): string {
  const agents = investigationLines(result.investigation);
  if (unreadable)
    return [...agents, `.tolva/config.yml on ${result.base} is unreadable: ${unreadable}`].join(
      '\n',
    );
  if (added.length === 0)
    return [...agents, `The recorded setup on ${result.base} is up to date.`].join('\n');
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : `Would open a pull request from ${result.branch}`;
  const lines = [`Suggested in .tolva/config.yml, commented out: ${added.join(', ')}`, next];
  return [...agents, ...lines].join('\n');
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
  return [`Drafted by ${draft.agent}: purpose and ${draft.features} feature(s), all proposed.`];
}
