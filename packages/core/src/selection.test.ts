import { describe, expect, it } from 'vitest';
import { selectReview } from './selection.ts';

const files = (...paths: string[]) =>
  paths.map((path) => ({ path, added: [], removed: [], addedLines: [] }));

describe('selectReview', () => {
  it('reviews code changes', () => {
    expect(
      selectReview({ origin: 'human', files: files('src/a.ts', 'README.md'), failedBefore: [] }),
    ).toEqual({ run: true });
  });

  it('stops early when cheaper checks already failed', () => {
    expect(
      selectReview({
        origin: 'human',
        files: files('src/a.ts'),
        failedBefore: ['CI', 'transition'],
      }),
    ).toEqual({
      run: false,
      reason: 'CI and transition already failed',
    });
  });

  it.each([
    [{ origin: 'human', files: files() }, 'no changes'],
    [
      { origin: 'human', files: files('docs/x.md', 'LICENSE', 'CHANGELOG.md') },
      'documentation only',
    ],
    [
      {
        origin: 'dependency',
        files: files('package.json', 'pnpm-lock.yaml', 'app/build.gradle.kts'),
      },
      'dependency manifests only',
    ],
  ] as const)('skips %j', (input, reason) => {
    expect(selectReview({ ...input, files: [...input.files], failedBefore: [] })).toEqual({
      run: false,
      reason,
    });
  });

  it('reviews dependency updates that touch code, such as migrations', () => {
    expect(
      selectReview({
        origin: 'dependency',
        files: files('package.json', 'src/a.ts'),
        failedBefore: [],
      }).run,
    ).toBe(true);
  });
});
