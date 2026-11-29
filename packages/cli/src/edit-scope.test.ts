import { describe, expect, it } from 'vitest';
import { allows, isProtected } from './edit-scope.ts';

describe('edit scope', () => {
  it('protects tests, tolva config, CI, and lockfiles', () => {
    expect(
      [
        'src/a.test.ts',
        '.tolva/config.yml',
        '.github/workflows/ci.yml',
        '.circleci/config.yml',
        'pnpm-lock.yaml',
        'sub/go.sum',
      ].every(isProtected),
    ).toBe(true);
    expect(['src/a.ts', 'README.md', '.github/ISSUE_TEMPLATE/bug.yml'].some(isProtected)).toBe(
      false,
    );
  });

  it('allows subjects, globs, and protected files only through narrow globs', () => {
    const scope = { subjects: ['.github/workflows/ci.yml'], edits: ['**/*', 'tests/**'] };
    expect(allows(scope, '.github/workflows/ci.yml')).toBe(true);
    expect(allows(scope, 'src/x.ts')).toBe(true);
    expect(allows(scope, 'tests/a.py')).toBe(true);
    expect(allows(scope, 'src/x.test.ts')).toBe(false);
    expect(allows(scope, '.github/workflows/release.yml')).toBe(false);
    expect(allows({ subjects: [], edits: [] }, 'src/x.ts')).toBe(false);
  });
});
