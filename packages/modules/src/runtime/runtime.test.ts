import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { runtime, runtimeModule } from './index.ts';
import { runtimeSpecs } from './specs.ts';

const found = async (files: Record<string, string>, module = runtime) =>
  (await signalsOf(module, files)).map((s) => [
    s.location?.path,
    s.location?.startLine,
    s.value.runtime,
    s.value.version,
  ]);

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
      'docker/app.Dockerfile':
        'FROM node:20-alpine AS build\nFROM python:3.12-slim\nFROM mynode:12\n',
    };
    expect(await found(files)).toEqual([
      ['.circleci/config.yml', 4, 'ruby', '3.2.4'],
      ['.github/workflows/ci.yml', 5, 'node', '18'],
      ['.github/workflows/ci.yml', 10, 'ruby', '3.1'],
      ['.nvmrc', 1, 'node', 'v16.20.0'],
      ['.tool-versions', 2, 'python', '3.8.18'],
      ['docker/app.Dockerfile', 1, 'node', '20'],
    ]);
  });

  it('covers Go, Java, PHP, and .NET', async () => {
    const files = {
      'go.mod': 'module x\n\ngo 1.21\n\ntoolchain go1.22.5\n',
      '.sdkmanrc': 'java=21.0.2-tem\n',
      'global.json': '{ "sdk": { "version": "6.0.400" } }',
      '.github/workflows/ci.yml':
        'steps:\n  - with:\n      java-version: 17\n      php-version: "8.0"\n      go-version: 1.25\n',
      Dockerfile:
        'FROM eclipse-temurin:1.8\nFROM mcr.microsoft.com/dotnet/sdk:7.0 AS build\nFROM golang:1.24-alpine\n',
    };
    expect(await found(files)).toEqual([
      ['.github/workflows/ci.yml', 4, 'php', '8.0'],
      ['.github/workflows/ci.yml', 5, 'go', '1.25'],
      ['Dockerfile', 2, 'dotnet', '7.0'],
      ['Dockerfile', 3, 'go', '1.24'],
      ['global.json', 1, 'dotnet', '6.0.400'],
      ['go.mod', 1, 'go', '1.22.5'],
    ]);
  });

  it('ignores aliases and lines it does not know, and takes runtimes from plugins', async () => {
    expect(
      await found({ '.nvmrc': 'lts/*\n', '.python-version': '3\n', '.java-version': '21\n' }),
    ).toEqual([]);
    const node = runtimeSpecs.find((spec) => spec.id === 'node');
    expect([node?.lineOf('18.2.0'), node?.lineOf('latest')]).toEqual(['18', undefined]);
    const deno = {
      id: 'deno',
      files: [{ path: '.dvmrc' }],
      setupKey: 'deno-version:',
      images: ['denoland/deno'],
      tools: ['deno'],
      lineOf: (v: string) => v.split('.')[0],
      endOfLife: { '1': '2025-10-09' },
    };
    expect(await found({ '.dvmrc': '1.46.3\n' }, runtimeModule([deno]))).toEqual([
      ['.dvmrc', 1, 'deno', '1.46.3'],
    ]);
  });
});
