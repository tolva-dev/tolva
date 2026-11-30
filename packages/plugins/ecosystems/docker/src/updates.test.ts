import { describe, expect, it } from 'vitest';
import { dockerUpdates, imageReferences } from './updates.ts';

const read = (path: string, file: { removed?: string[]; added?: string[]; hunks?: string[][] }) =>
  dockerUpdates
    .read({ path, removed: [], added: [], ...file })
    .map(({ name, from, to }) => [name, from, to]);

describe('dockerUpdates.read', () => {
  it.each([
    [
      'tag',
      'FROM node:20.1.0-alpine',
      'FROM node:20.2.0-alpine',
      ['node', '20.1.0-alpine', '20.2.0-alpine'],
    ],
    [
      'digest',
      'FROM alpine@sha256:aaa',
      'FROM alpine@sha256:bbb',
      ['alpine', 'sha256:aaa', 'sha256:bbb'],
    ],
    [
      'tag and digest',
      'FROM ubuntu:22.04@sha256:aaa',
      'FROM ubuntu:22.04@sha256:bbb',
      ['ubuntu', '22.04@sha256:aaa', '22.04@sha256:bbb'],
    ],
    [
      'registry with a port',
      'from registry.local:5000/team/app:1 as base',
      'FROM registry.local:5000/team/app:2 AS base',
      ['registry.local:5000/team/app', '1', '2'],
    ],
    [
      'platform flag',
      'FROM --platform=$BUILDPLATFORM golang:1.22 AS build',
      'FROM --platform=$BUILDPLATFORM golang:1.23 AS build',
      ['golang', '1.22', '1.23'],
    ],
    ['untagged to tagged', 'FROM python', 'FROM python:3.13', ['python', 'latest', '3.13']],
  ])('reads a %s bump', (_, removed, added, expected) => {
    expect(read('Dockerfile', { removed: [removed], added: [added] })).toEqual([expected]);
  });

  it('pairs each stage of a multi-stage build by image and alias', () => {
    const removed = [
      'FROM golang:1.22 AS build',
      'FROM golang:1.22-alpine AS test',
      'FROM node:20',
    ];
    const added = ['FROM golang:1.23 AS build', 'FROM golang:1.22-alpine AS test', 'FROM node:22'];
    expect(read('deploy/app.Dockerfile', { removed, added })).toEqual([
      ['golang', '1.22', '1.23'],
      ['node', '20', '22'],
    ]);
  });

  it('substitutes ARG values the hunks show, with defaults', () => {
    const hunks = [
      [
        '-ARG NODE_VERSION=20.1.0',
        '+ARG NODE_VERSION="20.2.0"',
        ' ARG DISTRO',
        ' FROM node:${NODE_VERSION}-alpine AS app',
      ],
      [' FROM ${BASE:-debian}:bookworm', '-FROM python:$PY', '+FROM python:3.13', ' FROM scratch'],
    ];
    expect(read('Dockerfile', { hunks })).toEqual([['node', '20.1.0-alpine', '20.2.0-alpine']]);
  });

  it('ignores files that are not Dockerfiles and images that change name', () => {
    expect(read('docker-compose.yml', { removed: ['FROM a:1'], added: ['FROM a:2'] })).toEqual([]);
    expect(read('Dockerfile.prod', { removed: ['FROM a:1'], added: ['FROM b:2'] })).toEqual([]);
  });
});

describe('dockerUpdates.read on compose files', () => {
  it.each([
    ['compose.yaml', 'image: postgres:16.1', 'image: postgres:16.2', ['postgres', '16.1', '16.2']],
    [
      'deploy/docker-compose.prod.yml',
      'image: "ghcr.io/team/app:1.0.0" # pinned',
      "image: 'ghcr.io/team/app:1.1.0'",
      ['ghcr.io/team/app', '1.0.0', '1.1.0'],
    ],
    [
      'docker-compose.yml',
      'image: redis@sha256:aaa',
      'image: redis@sha256:bbb',
      ['redis', 'sha256:aaa', 'sha256:bbb'],
    ],
  ])('reads an image bump in %s', (path, removed, added, expected) => {
    expect(read(path, { removed: [`    ${removed}`], added: [`    ${added}`] })).toEqual([
      expected,
    ]);
  });

  it('skips interpolated images, renamed images, and other YAML files', () => {
    const interpolated = { removed: ['image: app:${TAG}'], added: ['image: app:${NEXT}'] };
    expect(read('compose.yml', interpolated)).toEqual([]);
    expect(read('compose.yml', { removed: ['image: a:1'], added: ['image: b:2'] })).toEqual([]);
    expect(read('k8s/deploy.yml', { removed: ['image: a:1'], added: ['image: a:2'] })).toEqual([]);
  });
});

describe('imageReferences', () => {
  it('finds FROM lines, compose and workflow images, and workflow containers', () => {
    expect(imageReferences('node')).toEqual([
      'FROM node:',
      'FROM node@',
      'image: node:',
      'image: node@',
      'image: "node:',
      'image: "node@',
      "image: 'node:",
      "image: 'node@",
      'container: node:',
      'container: node@',
      'container: "node:',
      'container: "node@',
      "container: 'node:",
      "container: 'node@",
    ]);
  });
});
