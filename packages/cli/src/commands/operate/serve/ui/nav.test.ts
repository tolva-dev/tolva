import { describe, expect, it } from 'vitest';
import { isCurrent, navHref, scopeOf } from './nav.ts';

describe('scopeOf', () => {
  it.each([
    { path: '/', repo: undefined, scope: 'overall' },
    { path: '/', repo: 'o/r', scope: 'repository' },
    { path: '/log', repo: undefined, scope: 'repository' },
    { path: '/settings/agents', repo: 'o/r', scope: 'settings' },
    { path: '/pull', repo: 'o/r', scope: 'repository' },
  ] as const)('$path with $repo is $scope', ({ path, repo, scope }) => {
    expect(scopeOf(path, repo, 'repository')).toBe(scope);
  });
});

describe('navigation', () => {
  it('carries the repository on repository links only', () => {
    expect(navHref('repository', '/log', 'o/r')).toBe('/log?repo=o%2Fr');
    expect(navHref('overall', '/usage', 'o/r')).toBe('/usage');
  });

  it.each([
    { scope: 'overall', item: '/', path: '/', repo: undefined, current: true },
    { scope: 'repository', item: '/', path: '/', repo: undefined, current: false },
    { scope: 'repository', item: '/', path: '/', repo: 'o/r', current: true },
    { scope: 'overall', item: '/', path: '/', repo: 'o/r', current: false },
    { scope: 'repository', item: '/log', path: '/log', repo: undefined, current: true },
  ] as const)('$scope $item on $path ($repo): $current', ({ scope, item, path, repo, current }) => {
    expect(isCurrent(scope, item, path, repo)).toBe(current);
  });
});
