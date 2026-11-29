import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { lineOf } from './eol.ts';
import { runtime } from './index.ts';

describe('runtime module', () => {
  it('finds end-of-life versions in version files, workflows, CircleCI, and Dockerfiles', async () => {
    const files = {
      '.nvmrc': 'v16.20.0\n',
      '.ruby-version': '3.4.1\n',
      '.tool-versions': 'nodejs 24.1.0\npython 3.8.18\n',
      '.github/workflows/ci.yml': [
        'jobs:',
        '  test:',
        '    strategy:',
        '      matrix:',
        "        node-version: [18.x, '24']",
        '    steps:',
        '      - uses: actions/setup-node@v6',
        '      - uses: ruby/setup-ruby@v1',
        '        with:',
        '          ruby-version: "3.1" # old',
      ].join('\n'),
      '.circleci/config.yml': 'jobs:\n  a:\n    docker:\n      - image: cimg/ruby:3.2.4\n',
      'docker/app.Dockerfile': 'FROM node:20-alpine AS build\nFROM python:3.12-slim\n',
    };
    const signals = await signalsOf(runtime, files);
    expect(
      signals.map((s) => [
        s.location?.path,
        s.location?.startLine,
        s.value.runtime,
        s.value.version,
      ]),
    ).toEqual([
      ['.circleci/config.yml', 4, 'ruby', '3.2'],
      ['.github/workflows/ci.yml', 5, 'node', '18'],
      ['.github/workflows/ci.yml', 10, 'ruby', '3.1'],
      ['.nvmrc', 1, 'node', 'v16.20.0'],
      ['.tool-versions', 2, 'python', '3.8.18'],
      ['docker/app.Dockerfile', 1, 'node', '20'],
    ]);
    expect(signals[0]?.message).toBe('ruby 3.2 reached its end of life on 2026-03-31');
  });

  it('ignores aliases and versions it does not know', async () => {
    expect(await signalsOf(runtime, { '.nvmrc': 'lts/*\n', '.python-version': '3\n' })).toEqual([]);
    expect([
      lineOf('node', '18.2.0'),
      lineOf('ruby', '3.1.2'),
      lineOf('python', '3'),
      lineOf('node', 'latest'),
    ]).toEqual(['18', '3.1', undefined, undefined]);
  });
});
