import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { pipfileLock, poetryLock, uvLock } from './lockfiles.ts';

const poetryProject = [
  '[tool.poetry]',
  'name = "app"',
  '',
  '[tool.poetry.dependencies]',
  'python = "^3.12"',
  'Requests = "^2.31"',
  'typing_extensions = "*"',
].join('\n');

const uvProject = [
  '[project]',
  'name = "app"',
  'dependencies = ["httpx>=0.27", "rich"]',
  '',
  '[tool.uv]',
  'dev-dependencies = []',
].join('\n');

const pipfile = ['[packages]', 'flask = "*"', '', '[dev-packages]', 'pytest = "*"'].join('\n');

const poetryLockText = '[[package]]\nname = "requests"\nversion = "2.31.0"\n';
const uvLockText = '[[package]]\nname = "httpx"\nversion = "0.27.0"\n';
const pipfileLockText = JSON.stringify({
  default: { flask: { version: '==3.0.0' }, click: { version: '==8.1.7' } },
  develop: {},
});

describe('Python lockfiles', () => {
  it.each([
    [poetryLock, { 'pyproject.toml': poetryProject }, ['poetry.lock']],
    [poetryLock, { 'pyproject.toml': uvProject }, []],
    [uvLock, { 'pyproject.toml': uvProject }, ['uv.lock']],
    [uvLock, { 'pyproject.toml': '[tool.uv]\n' }, []],
    [pipfileLock, { Pipfile: pipfile }, ['Pipfile.lock']],
    [pipfileLock, { Pipfile: '[requires]\npython_version = "3.12"\n' }, []],
  ])('expects %# where the manifests call for it', async (spec, files, expected) => {
    expect(await spec.expected?.(memoryFs(files))).toEqual(expected);
  });

  it.each([
    [poetryLock, poetryLockText, { 'pyproject.toml': poetryProject }, ['typing-extensions']],
    [uvLock, uvLockText, { 'pyproject.toml': uvProject }, ['rich']],
    [pipfileLock, pipfileLockText, { Pipfile: pipfile }, ['pytest']],
  ])('names declared dependencies lockfile %# does not lock', async (spec, text, files, names) => {
    expect(await spec.unlocked?.(text, memoryFs(files))).toEqual(names);
  });

  it('reads the pinned packages of a Pipfile.lock', () => {
    expect(pipfileLock.parse?.(pipfileLockText)).toEqual([
      { name: 'flask', version: '3.0.0' },
      { name: 'click', version: '8.1.7' },
    ]);
  });
});
