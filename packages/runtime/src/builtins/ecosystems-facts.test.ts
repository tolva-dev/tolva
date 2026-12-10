import { detectFacts } from '@tolva/core';
import { runtime } from '@tolva/plugin-checks-runtime';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../cli/io.fixtures.ts';
import { builtinSignals } from './ecosystems.fixtures.ts';
import { builtins } from './index.ts';

const { ecosystems } = builtins;
describe('built-in ecosystem facts', () => {
  it('detects languages, package managers, test runners, and CI from marker files', async () => {
    const fs = memoryFs({
      'package.json': '{}',
      'tsconfig.json': '{}',
      'pnpm-lock.yaml': '',
      'vitest.config.ts': '',
      '.github/workflows/ci.yml': '',
      '.circleci/config.yml': '',
    });
    expect(await detectFacts(fs, { ecosystems, ci: builtins.ci })).toEqual({
      languages: ['javascript', 'typescript'],
      packageManagers: ['pnpm'],
      testRunners: ['vitest'],
      ci: ['circleci', 'github-actions'],
    });
  });

  it('detects TypeScript in a monorepo without a root tsconfig.json', async () => {
    const fs = memoryFs({ 'tsconfig.base.json': '{}', 'packages/cli/tsconfig.json': '{}' });
    expect((await detectFacts(fs, { ecosystems, ci: builtins.ci })).languages).toEqual([
      'typescript',
    ]);
  });

  it('detects Python, Go, Maven, PHP, .NET, and Docker package managers', async () => {
    const fs = memoryFs({
      'requirements.txt': '',
      'uv.lock': '',
      'go.mod': '',
      'pom.xml': '',
      'composer.json': '{}',
      'src/App/App.csproj': '',
      'deploy/Dockerfile': '',
    });
    expect(await detectFacts(fs, { ecosystems, ci: builtins.ci })).toMatchObject({
      languages: ['python', 'go', 'jvm', 'php', 'csharp'],
      packageManagers: ['pip', 'uv', 'gomod', 'maven', 'composer', 'nuget', 'docker'],
    });
  });

  it('detects Swift, Dart, Elixir, Scala, and C/C++', async () => {
    const fs = memoryFs({
      'Package.swift': '',
      'pubspec.yaml': '',
      'mix.exs': '',
      'build.sbt': '',
      'CMakeLists.txt': '',
    });
    expect(await detectFacts(fs, { ecosystems, ci: builtins.ci })).toMatchObject({
      languages: ['scala', 'swift', 'dart', 'elixir', 'cpp'],
      packageManagers: ['sbt', 'swiftpm', 'pub', 'mix'],
    });
  });

  it.each([
    [{ 'scripts/deploy.sh': 'echo\n' }, ['shell']],
    [{ 'lib/prompt.zsh': '' }, ['shell']],
    [{ 'bin/setup': '#!/usr/bin/env bash\nset -eu\n' }, ['shell']],
    [{ 'bin/console': '#!/usr/bin/env ruby\n', Makefile: 'all:\n' }, []],
  ])('detects shell scripts by extension or shebang (%o)', async (files, languages) => {
    const facts = await detectFacts(memoryFs(files), { ecosystems, ci: builtins.ci });
    expect(facts.languages).toEqual(languages);
  });
});

const pins = async (files: Record<string, string>) =>
  (await builtinSignals(runtime, files)).map((s) => [
    s.location?.path,
    s.location?.startLine,
    s.value.runtime,
    s.value.version,
  ]);

describe('built-in runtimes', () => {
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
    expect(await pins(files)).toEqual([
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
    expect(await pins(files)).toEqual([
      ['.github/workflows/ci.yml', 4, 'php', '8.0'],
      ['.github/workflows/ci.yml', 5, 'go', '1.25'],
      ['Dockerfile', 2, 'dotnet', '7.0'],
      ['Dockerfile', 3, 'go', '1.24'],
      ['global.json', 1, 'dotnet', '6.0.400'],
      ['go.mod', 1, 'go', '1.22.5'],
    ]);
  });

  it('ignores aliases and lines it does not know', async () => {
    expect(
      await pins({ '.nvmrc': 'lts/*\n', '.python-version': '3\n', '.java-version': '21\n' }),
    ).toEqual([]);
    const node = ecosystems.flatMap((e) => e.runtimes ?? []).find((spec) => spec.id === 'node');
    expect([node?.lineOf('18.2.0'), node?.lineOf('latest')]).toEqual(['18', undefined]);
  });
});
