import type { IgnoreFile } from '@tolva/plugin';

/** `.semgrepignore`: each path pattern it leaves out of the scan. */
export const semgrepIgnores: IgnoreFile = {
  tool: 'semgrep',
  paths: ['**/.semgrepignore'],
  entries: (content) =>
    content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#')),
};
