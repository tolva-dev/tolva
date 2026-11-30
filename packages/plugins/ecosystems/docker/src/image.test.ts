import { describe, expect, it } from 'vitest';
import { manifestRef, parseImage, repositoryOf, versionOf } from './image.ts';

describe('image references', () => {
  it.each([
    ['node', { name: 'node' }, 'latest'],
    ['node:20-alpine', { name: 'node', tag: '20-alpine' }, '20-alpine'],
    ['localhost:5000/app', { name: 'localhost:5000/app' }, 'latest'],
    [
      'ghcr.io/o/app:1@sha256:abc',
      { name: 'ghcr.io/o/app', tag: '1', digest: 'sha256:abc' },
      '1@sha256:abc',
    ],
    ['alpine@sha256:abc', { name: 'alpine', digest: 'sha256:abc' }, 'sha256:abc'],
  ])('parses %s', (text, ref, version) => {
    expect(parseImage(text)).toEqual(ref);
    expect(versionOf(parseImage(text))).toBe(version);
  });

  it.each([
    ['3.20', '3.20'],
    ['3.20@sha256:abc', 'sha256:abc'],
    ['sha256:abc', 'sha256:abc'],
  ])('fetches version %s by %s', (version, ref) => {
    expect(manifestRef(version)).toBe(ref);
  });

  it.each([
    ['node', 'registry-1.docker.io', 'library/node', true],
    ['docker.io/bitnami/redis', 'registry-1.docker.io', 'bitnami/redis', true],
    ['ghcr.io/astral-sh/uv', 'ghcr.io', 'astral-sh/uv', true],
    ['mcr.microsoft.com/dotnet/sdk', 'mcr.microsoft.com', 'dotnet/sdk', false],
  ])('finds the registry of %s', (name, registry, path, token) => {
    const repository = repositoryOf(name);
    expect([repository.registry, repository.path, !!repository.tokenUrl]).toEqual([
      registry,
      path,
      token,
    ]);
  });
});
