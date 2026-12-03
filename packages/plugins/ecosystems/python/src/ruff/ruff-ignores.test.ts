import { describe, expect, it } from 'vitest';
import { ruffIgnores } from './ruff-ignores.ts';

describe('ruffIgnores', () => {
  it('lists the ignores of the tool.ruff tables of pyproject.toml', () => {
    const content = [
      '[project]',
      'exclude = ["not-ruff"]',
      '[tool.ruff]',
      'extend-exclude = ["migrations"]',
      '[tool.ruff.lint]',
      'select = ["E", "F"]',
      'ignore = ["E501",',
      '  "F401"]',
      '[tool.ruff.lint.per-file-ignores]',
      '"tests/*" = ["S101"]',
      '[tool.ruff.format]',
      'exclude = ["generated"]',
    ].join('\n');
    expect(ruffIgnores.entries(content, 'pyproject.toml')).toEqual([
      'extend-exclude: migrations',
      'ignore: E501',
      'ignore: F401',
      'per-file-ignores: tests/* S101',
    ]);
  });

  it('reads every table of ruff.toml', () => {
    const content = 'extend-ignore = ["E741"]\n[lint]\nignore = ["B008"]\n';
    expect(ruffIgnores.entries(content, 'ruff.toml')).toEqual([
      'extend-ignore: E741',
      'ignore: B008',
    ]);
  });
});
