import type { UpdateBot } from '@tolva/core';

const renovateRebase = /- \[ \] (<!-- rebase-check -->)/;

const dependabot: UpdateBot = {
  id: 'dependabot',
  owns: (pull) => pull.author === 'dependabot[bot]',
  rebase: () => ({
    kind: 'comment',
    body: '@dependabot rebase',
    reason: 'conflicts with its base; asked Dependabot to rebase',
  }),
};

const renovate: UpdateBot = {
  id: 'renovate',
  owns: (pull) => pull.author === 'renovate[bot]',
  rebase: (pull) =>
    renovateRebase.test(pull.body)
      ? {
          kind: 'body',
          body: pull.body.replace(renovateRebase, '- [x] $1'),
          reason: 'conflicts with its base; asked Renovate to rebase',
        }
      : undefined,
};

export const bots: UpdateBot[] = [dependabot, renovate];
