import { describe, expect, it } from 'vitest';
import { selectReview } from './selection.ts';

const files = (...paths: string[]) =>
  paths.map((path) => ({ path, added: [], removed: [], addedLines: [] }));

describe('selectReview', () => {
  it.each([
    [files('src/a.ts', 'README.md'), { run: true }],
    [files('package.json', 'pnpm-lock.yaml'), { run: true }],
    [files(), { run: false, reason: 'no changes' }],
    [files('docs/x.md', 'LICENSE', 'CHANGELOG.md'), { run: false, reason: 'documentation only' }],
  ])('decides %j', (changed, decision) => {
    expect(selectReview({ files: changed })).toEqual(decision);
  });
});
