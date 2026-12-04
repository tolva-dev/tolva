import { describe, expect, it } from 'vitest';
import { event } from './event.ts';

describe('event', () => {
  it.each([
    [{ CIRCLE_PULL_REQUEST: 'https://github.com/o/r/pull/12' }, { pull: 12 }],
    [{ CIRCLE_PULL_REQUEST: 'https://bitbucket.org/o/r/pull-requests/7/' }, { pull: 7 }],
    [{ CIRCLE_PR_NUMBER: '31' }, { pull: 31 }],
    [{ CIRCLE_BRANCH: 'main' }, {}],
  ])('reads the pull request of a CircleCI job from %j', async (env, expected) => {
    expect(await event({ CIRCLECI: 'true', ...env })).toEqual(expected);
  });

  it('knows nothing outside CircleCI', async () => {
    expect(await event({ CIRCLE_PR_NUMBER: '31' })).toBeUndefined();
  });
});
