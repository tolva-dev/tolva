import type { ForgeSite } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { pageUrl } from './links.ts';

const forge: ForgeSite = {
  name: 'Forge',
  web: {
    blob: 'https://f/o/r/blob/{ref}/{path}',
    commit: 'https://f/o/r/commit/{sha}',
    line: '#L{start}',
    lines: '#L{start}-L{end}',
    pull: 'https://f/o/r/pull/{number}',
    issue: 'https://f/o/r/issues/{number}',
  },
  limits: { commentChars: 1000 },
};

describe('pageUrl', () => {
  it.each([
    ['pull', 12, 'https://f/o/r/pull/12'],
    ['issue', 9, 'https://f/o/r/issues/9'],
    ['run', 77, undefined],
  ] as const)('fills the %s template', (page, key, url) => {
    expect(pageUrl(forge, page, key)).toBe(url);
  });
});
