import type { PullRequestDetails } from '@tolva/forge';

export type Repair =
  | { kind: 'none'; reason: string }
  | { kind: 'comment'; body: string; reason: string }
  | { kind: 'body'; body: string; reason: string };

const renovateRebase = /- \[ \] (<!-- rebase-check -->)/;

export function repairFor(pull: PullRequestDetails, requestedFor: string | undefined): Repair {
  if (pull.mergeableState !== 'dirty')
    return { kind: 'none', reason: `nothing to repair (${pull.mergeableState})` };
  if (requestedFor === pull.headSha)
    return { kind: 'none', reason: 'a rebase was already requested for this head' };
  if (pull.author === 'dependabot[bot]') {
    return {
      kind: 'comment',
      body: '@dependabot rebase',
      reason: 'conflicts with its base; asked Dependabot to rebase',
    };
  }
  if (pull.author === 'renovate[bot]' && renovateRebase.test(pull.body)) {
    const body = pull.body.replace(renovateRebase, '- [x] $1');
    return { kind: 'body', body, reason: 'conflicts with its base; asked Renovate to rebase' };
  }
  return {
    kind: 'none',
    reason: 'conflicts with its base; tolva does not push to this author’s branch',
  };
}
