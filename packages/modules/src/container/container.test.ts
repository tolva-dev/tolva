import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { container } from './index.ts';

describe('container module', () => {
  it('reports base images without a tag or on latest, but not stages, digests, or arguments', async () => {
    const dockerfile = [
      'ARG BASE=node:24',
      'FROM --platform=linux/amd64 node AS deps',
      'FROM deps AS build',
      'FROM registry.example.com:5000/team/tool:latest',
      'FROM ${BASE}',
      'FROM alpine@sha256:abc',
      'FROM gcr.io/distroless/nodejs24:nonroot',
    ].join('\n');
    const signals = await signalsOf(container, { Dockerfile: dockerfile });
    expect(
      signals
        .filter((s) => s.rule === 'container/unpinned-base-image')
        .map((s) => [s.location?.startLine, s.value.image]),
    ).toEqual([
      [2, 'node'],
      [4, 'registry.example.com:5000/team/tool:latest'],
    ]);
    expect(signals.some((s) => s.rule === 'container/root-user')).toBe(false);
  });

  it('reports a final stage that runs as root', async () => {
    const rules = async (text: string) =>
      (await signalsOf(container, { 'app/Dockerfile.prod': text })).map((s) => [s.rule, s.message]);
    expect(
      await rules('FROM node:24 AS build\nUSER app\nFROM node:24-slim\nCMD ["node"]\n'),
    ).toEqual([['container/root-user', 'The final stage sets no USER, so it runs as root']]);
    expect(await rules('FROM node:24\nUSER app\nUSER root\n')).toEqual([
      ['container/root-user', 'The final stage switches back to root'],
    ]);
    expect(await rules('FROM node:24\nuser node\n')).toEqual([]);
    expect(await rules('FROM scratch\n')).toEqual([]);
  });
});
