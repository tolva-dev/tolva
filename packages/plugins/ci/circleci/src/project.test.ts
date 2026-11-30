import { describe, expect, it } from 'vitest';
import { projectOf, slugOfRemote, tokenOf } from './project.ts';

const context = { sha: 'a', remote: undefined, forge: undefined, env: {}, settings: undefined };

describe('slugOfRemote', () => {
  it.each([
    ['https://github.com/o/r.git', 'gh/o/r'],
    ['https://github.com/o/r', 'gh/o/r'],
    ['git@github.com:o/r.git', 'gh/o/r'],
    ['ssh://git@github.com/o/r.git', 'gh/o/r'],
    ['https://x-access-token:t@github.com/o/r.git', 'gh/o/r'],
    ['https://bitbucket.org/o/r.git', 'bb/o/r'],
    ['https://gitlab.com/o/r.git', undefined],
    ['/tmp/origin.git', undefined],
  ])('%s is %s', (remote, slug) => {
    expect(slugOfRemote(remote)).toBe(slug);
  });
});

describe('settings', () => {
  it('prefers the configured project and token over the origin and environment', () => {
    const settings = { project: 'circleci/org/project', token: 'configured' };
    const env = { CIRCLE_TOKEN: 'env' };
    const remote = 'https://github.com/o/r';
    expect(projectOf({ ...context, settings, remote })).toBe('circleci/org/project');
    expect(projectOf({ ...context, remote })).toBe('gh/o/r');
    expect(tokenOf({ ...context, settings, env })).toBe('configured');
    expect(tokenOf({ ...context, env })).toBe('env');
    expect(tokenOf(context)).toBeUndefined();
  });
});
