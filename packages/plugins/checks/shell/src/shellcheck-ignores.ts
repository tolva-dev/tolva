import type { IgnoreFile } from '@tolva/plugin';

/** `.shellcheckrc`: each check its `disable=` lines turn off, `all` included. */
export const shellcheckIgnores: IgnoreFile = {
  tool: 'shellcheck',
  paths: ['**/.shellcheckrc'],
  entries: (content) =>
    content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('disable='))
      .flatMap((line) => line.slice('disable='.length).split(','))
      .map((check) => `disable=${check.trim()}`),
};
