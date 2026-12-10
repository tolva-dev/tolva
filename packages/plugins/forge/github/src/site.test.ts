import { describe, expect, it } from 'vitest';
import { githubSite } from './site.ts';

describe('githubSite', () => {
  it('links into github.com and caps comments at GitHub’s limit', () => {
    expect(githubSite({ owner: 'o', name: 'r' })).toEqual({
      name: 'GitHub',
      web: {
        blob: 'https://github.com/o/r/blob/{ref}/{path}',
        commit: 'https://github.com/o/r/commit/{sha}',
        line: '#L{start}',
        lines: '#L{start}-L{end}',
        pull: 'https://github.com/o/r/pull/{number}',
        issue: 'https://github.com/o/r/issues/{number}',
        run: 'https://github.com/o/r/actions/runs/{id}',
      },
      limits: { commentChars: 65_536, annotations: 50 },
    });
  });
});
