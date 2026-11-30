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
}

export function renderInit(result: InitResult): string {
  if (result.alreadyOpen) return `A setup pull request is already open: ${result.pullRequest?.url}`;
  const files = result.files.map(
    (file) => `  ${file.action === 'create' ? 'create' : 'keep  '}  ${file.path}`,
  );
  const identity = result.identity ? identityLines(result.identity, result.repo ?? '') : [];
  if (!result.files.some((file) => file.action === 'create'))
    return ['Already set up:', ...files, '', ...identity].join('\n');
  const next = result.pullRequest
    ? `Opened ${result.pullRequest.url}`
    : `Would open a pull request from ${result.branch}`;
  const drafted = draftLine(result.draft);
  return [`Files against ${result.base}:`, ...files, '', ...identity, ...drafted, next].join('\n');
}

function draftLine(draft: InitResult['draft']): string[] {
  if (!draft) return [];
  if (draft.error)
    return [`Draft by ${draft.agent} failed (${draft.error}); templates used instead.`];
  if (draft.stopped) return [`Draft by ${draft.agent} ${draft.stopped}; templates used instead.`];
  return [`Drafted by ${draft.agent}: purpose and ${draft.features} feature(s), all proposed.`];
}
